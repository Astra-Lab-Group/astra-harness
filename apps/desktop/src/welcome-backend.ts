/**
 * Native welcome operations.
 *
 * The welcome page is a connection list, not a sign-in form
 * (`docs/design/desktop-connections.md` §5.7), so this backend answers two
 * questions: what connections exist, and what the Host's own preferences are.
 *
 * What it deliberately no longer does: sign in, store an API key, or choose a
 * model. Signing in is a Host feature that ships in the Web client's settings
 * (`packages/client/ui-settings-account`), which a user reaches after connecting;
 * a native copy of that flow existed only to serve a page that asked for it
 * first.
 *
 * `account-backend.ts` is left in place and unwired: the flow it implements -
 * OAuth and a WebSocket stream without a loaded page - is machinery a future
 * surface may want, and deleting it now would discard a working implementation to
 * save a file.
 *
 * @module welcome-backend
 */
import type { ProductEvent } from '@deepseek-ai/dsh-client-product-analytics/types'
import { randomUUID } from 'node:crypto'
import type { WelcomeConnection, WelcomeState } from './welcome-api.ts'

/** What the shell needs from the Host before the welcome page can draw. */
export interface WelcomeHostState {
  readonly writable: boolean
  readonly localePreference: string | null
  /** Effective Host theme preference; absent or invalid optional theme settings use system appearance. */
  readonly themePreference: 'light' | 'dark' | 'system'
}

/** Narrow operations available to the native welcome flow. */
export interface DesktopWelcomeBackend {
  /** @returns the current Host policy; every read observes live configuration. */
  analyticsEnabled(): Promise<boolean>
  /** @param event - desktop-owned fields. @returns after local Host intake. */
  report(event: ProductEvent): Promise<void>
  /** @returns the Host's language and theme preferences, without credential values. */
  read(): Promise<WelcomeHostState>
  /** @returns The saved UI language without provider requests. */
  readLocalePreference(): Promise<string | null>
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Read the connection list the welcome page draws.
 *
 * Kept separate from {@link connectDesktopWelcome} because it needs the connection
 * store, not the Host: the page lists what the user may connect to, and the store
 * is the shell's own file (`docs/design/desktop-connections.md` §3).
 *
 * @param entries - the store's records.
 * @param probe - optional reachability probe; absent means reachability is unknown.
 * @returns one row per entry, in store order.
 */
export async function readWelcomeConnections(
  entries: readonly { id: string; label: string; url: string; default?: boolean }[],
  probe?: (url: string) => Promise<{ reachable: boolean; failureReason?: string }>,
): Promise<WelcomeState> {
  const connections: WelcomeConnection[] = []
  for (const entry of entries) {
    const base = {
      id: entry.id,
      label: entry.label,
      url: entry.url,
      ...(entry.default === true ? { default: true } : {}),
    }
    if (probe === undefined) {
      connections.push(base)
      continue
    }
    try {
      const result = await probe(entry.url)
      connections.push({
        ...base,
        reachable: result.reachable,
        ...(result.failureReason === undefined ? {} : { failureReason: result.failureReason }),
      })
    } catch (error) {
      // An entry whose probe throws is unreachable, not omitted: §5.2 rejects
      // hiding an entry, because hiding reads as "it does not exist".
      connections.push({
        ...base,
        reachable: false,
        failureReason: error instanceof Error ? error.message : String(error),
      })
    }
  }
  return { connections }
}

/**
 * Connect the native HTTP client to the Desktop Host; every request sends `cookie`
 * explicitly and uses no cookie jar.
 *
 * @param hostUrl - URL of the running Desktop Host; only its origin is used.
 * @param cookie - Cookie header returned by `authenticateWebHost` for this Host.
 * @param send - HTTP client for Host requests.
 * @returns metadata reads over standard RPC.
 */
export function connectDesktopWelcome(
  hostUrl: string,
  cookie: string,
  send: (input: string, init?: RequestInit) => Promise<Response> = fetch,
): DesktopWelcomeBackend {
  const origin = new URL(hostUrl).origin
  const invoke = async (
    request: { namespace: string; method: string; args: Record<string, unknown> },
    signal?: AbortSignal,
  ): Promise<unknown> => {
    const rpcId = randomUUID()
    const method = `${request.namespace}/${request.method}`
    const response = await send(new URL(`/api/${method}`, origin).href, {
      method: 'POST', redirect: 'error', ...(signal === undefined ? {} : { signal }),
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ type: 'client-request', rpcId, method, payload: { args: request.args } }),
    })
    if (!response.ok) throw new Error('desktop welcome: Web request failed')
    const envelope: unknown = await response.json()
    if (!record(envelope) || envelope.type !== 'server-response' || envelope.rpcId !== rpcId
      || !record(envelope.result) || envelope.result.ok !== true) {
      throw new Error('desktop welcome: Web RPC failed')
    }
    return envelope.result.value
  }
  const settingsNamespaces = async (): Promise<{ namespaces: unknown[]; writable: boolean }> => {
    const settings = await invoke({ namespace: 'settings', method: 'describe', args: {} })
    if (!record(settings) || !Array.isArray(settings.namespaces)) throw new Error('desktop welcome: missing settings namespaces')
    return { namespaces: settings.namespaces, writable: settings.writable === true }
  }
  const localePreference = (namespaces: unknown[]): string | null => {
    const locale: unknown = namespaces.find((item: unknown) => record(item) && item.ns === 'locale')
    if (!record(locale) || !record(locale.value)
      || (locale.value.preference !== undefined && typeof locale.value.preference !== 'string')) {
      throw new Error('desktop welcome: invalid locale preference')
    }
    return locale.value.preference ?? null
  }
  const themePreference = (namespaces: unknown[]): WelcomeHostState['themePreference'] => {
    const theme = namespaces.find(item => record(item) && item.ns === 'ui-theme')
    if (theme === undefined) return 'system'
    const preference = record(theme) && record(theme.value) ? theme.value.preference : undefined
    if (preference === 'light' || preference === 'dark' || preference === 'system') return preference
    console.warn('desktop appearance: invalid Host theme preference; using system appearance')
    return 'system'
  }
  return {
    async read(): Promise<WelcomeHostState> {
      const { namespaces, writable } = await settingsNamespaces()
      return { writable, localePreference: localePreference(namespaces), themePreference: themePreference(namespaces) }
    },
    async analyticsEnabled() {
      const enabled = await invoke({ namespace: 'productAnalytics', method: 'enabled', args: {} }, AbortSignal.timeout(1000))
      if (typeof enabled !== 'boolean') throw new Error('desktop analytics: invalid collection policy')
      return enabled
    },
    async report(event) { await invoke({ namespace: 'productAnalytics', method: 'report', args: { event } }, AbortSignal.timeout(1000)) },
    async readLocalePreference() {
      const { namespaces } = await settingsNamespaces()
      return localePreference(namespaces)
    },
  }
}
