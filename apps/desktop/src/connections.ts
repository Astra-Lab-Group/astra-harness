/**
 * Which host does this window talk to?
 *
 * The desktop shell spawns a host process and then points one window at it. Attaching to a host
 * that already exists — the orchestrator running on another machine, or the one already serving
 * this home — changes only where that URL comes from; the window itself is the same window.
 *
 * Resolution order:
 *
 *   --attach <id|url>   → that connection, or an ad-hoc URL
 *   default: true       → the connection the file marks as default
 *   otherwise           → spawn a local host (the behaviour before attach existed)
 *
 * A credential that cannot be resolved is an error, never a fallback: attaching without
 * authentication would present an unauthenticated window as if it were the owner's.
 *
 * The file is the repository's configuration SSOT format — S-expressions read directly as a data
 * subset, never YAML or JSON. Its shape is fixed by `docs/design/desktop-connections.md` §3.3.
 */
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

import {
  head,
  readAll,
  sym,
  textOf,
  write,
  type Raw,
  type Writable,
} from '@astra-lab-group/astra-dsh-util-sexp'

export type ConnectionKind = 'attach' | 'spawn'
export type ConnectionRole = 'orchestrator' | 'executor' | 'guardian'

export interface ConnectionEntry {
  readonly id: string
  readonly label?: string
  readonly kind: ConnectionKind
  readonly role?: ConnectionRole
  /** Metadata for grouping and alarms. Never used for authorisation: the host decides that. */
  readonly trust?: 'loopback' | 'lan' | 'sdwan' | 'external'
  readonly url?: string
  /** `env:VAR`, `keyring:service/account`, or absent. Never a literal secret. */
  readonly credential?: string
  readonly default?: boolean
}

export type AttachResolution =
  | { readonly kind: 'attach'; readonly entry: ConnectionEntry; readonly token?: string }
  | { readonly kind: 'spawn' }
  | { readonly kind: 'invalid'; readonly reason: string }

/** Fields a `connection` record may carry. Anything else is an error, not something to ignore. */
const KNOWN_FIELDS = new Set([
  'id',
  'label',
  'kind',
  'role',
  'trust',
  'url',
  'credential',
  'default',
])

/** Path of the connections file: `${XDG_CONFIG_HOME:-~/.config}/@deepseek-ai/dsh-desktop/connections.scm`. */
export function defaultConnectionsPath(env: NodeJS.ProcessEnv = process.env): string {
  const base = env.XDG_CONFIG_HOME?.trim()
  const root = base !== undefined && base !== '' ? base : join(homedir(), '.config')
  return join(root, '@deepseek-ai/dsh-desktop', 'connections.scm')
}

/**
 * The first `(name …)` child of a field list.
 *
 * Looked up by head symbol, never by arity: `(entries (connection …))` is exactly two elements
 * long, so an arity test reads a one-record collection as a field value.
 */
function field(node: Raw, name: string): readonly Raw[] | undefined {
  if (!Array.isArray(node)) return undefined
  return node.find((child): child is readonly Raw[] => Array.isArray(child) && head(child) === name)
}

/** Every `(name …)` child of a field list. */
function children(node: Raw, name: string): readonly (readonly Raw[])[] {
  if (!Array.isArray(node)) return []
  return node.filter((child): child is readonly Raw[] => Array.isArray(child) && head(child) === name)
}

/**
 * The text of a `(name "value")` field.
 *
 * `#f` and lists are not text. Passing a boolean through `textOf` yields the string "false", which
 * would make every entry claim a value nobody set.
 */
function fieldText(node: Raw, name: string): string | undefined {
  const value = field(node, name)
  if (value === undefined) return undefined
  const payload = value[1]
  if (payload === undefined || typeof payload === 'boolean' || Array.isArray(payload)) return undefined
  return textOf(payload)
}

/** A `(name #t)` field as a boolean; anything but `#t` reads as absent. */
function fieldTrue(node: Raw, name: string): boolean | undefined {
  const value = field(node, name)
  return value?.[1] === true ? true : undefined
}

function requireKind(value: string | undefined, index: number): ConnectionKind {
  if (value === 'attach' || value === 'spawn') return value
  throw new Error(`connections: entry ${index} has kind ${String(value)}; expected attach or spawn`)
}

function requireUrl(value: string | undefined, id: string): string | undefined {
  if (value === undefined) return undefined
  const url = value.trim()
  if (url === '') throw new Error(`connections: ${id} has an empty url`)
  if (!/^https?:\/\//i.test(url)) throw new Error(`connections: ${id} url must be http(s), got ${url}`)
  return url.replace(/\/+$/, '')
}

/** One `connection` record. Unknown fields are rejected rather than silently dropped. */
function parseConnection(node: Raw, index: number): ConnectionEntry {
  if (!Array.isArray(node) || head(node) !== 'connection') {
    throw new Error(`connections: entry ${index} is not a connection record`)
  }
  for (const child of node) {
    if (!Array.isArray(child)) continue
    const name = head(child)
    if (name === undefined) continue
    if (!KNOWN_FIELDS.has(name)) {
      throw new Error(`connections: entry ${index} has unknown field ${name}`)
    }
  }
  const id = fieldText(node, 'id')?.trim() ?? ''
  if (id === '') throw new Error(`connections: entry ${index} has no id`)
  const kind = requireKind(fieldText(node, 'kind'), index)
  const url = requireUrl(fieldText(node, 'url'), id)
  if (kind === 'attach' && url === undefined) throw new Error(`connections: ${id} is attach without a url`)
  const role = fieldText(node, 'role')
  const trust = fieldText(node, 'trust')
  const label = fieldText(node, 'label')
  const credential = fieldText(node, 'credential')
  return {
    id,
    kind,
    ...(label === undefined ? {} : { label }),
    ...(role === 'orchestrator' || role === 'executor' || role === 'guardian' ? { role } : {}),
    ...(trust === 'loopback' || trust === 'lan' || trust === 'sdwan' || trust === 'external'
      ? { trust }
      : {}),
    ...(url === undefined ? {} : { url }),
    ...(credential === undefined ? {} : { credential }),
    ...(fieldTrue(node, 'default') === true ? { default: true } : {}),
  }
}

/**
 * Parse the connections file.
 *
 * @param text - File contents: `(connections (schema N) (entries (connection …) …))`.
 * @returns Entries in file order; attach entries carry a url.
 * @throws when the document is not this shape, a field is unknown, an entry is invalid, an id
 *         repeats, or more than one entry is marked default.
 */
export function parseConnections(text: string): ConnectionEntry[] {
  const forms = readAll(text)
  const document = forms[0]
  if (!Array.isArray(document) || head(document) !== 'connections') {
    throw new Error('connections: the file must be a (connections …) document')
  }
  const collection = field(document, 'entries')
  if (collection === undefined) throw new Error('connections: the document must contain an (entries …) list')
  const entries = children(collection, 'connection').map((node, index) => parseConnection(node, index))

  const seen = new Set<string>()
  for (const entry of entries) {
    if (seen.has(entry.id)) throw new Error(`connections: duplicate id ${entry.id}`)
    seen.add(entry.id)
  }
  // Picking one silently would make the launch target depend on file order.
  if (entries.filter(entry => entry.default === true).length > 1) {
    throw new Error('connections: more than one entry is marked default')
  }
  return entries
}

/** One entry as a document node, omitting absent optional fields. */
function entryNode(entry: ConnectionEntry): Writable {
  return [
    sym('connection'),
    [sym('id'), sym(entry.id)],
    ...(entry.label === undefined ? [] : [[sym('label'), entry.label]]),
    [sym('kind'), sym(entry.kind)],
    ...(entry.role === undefined ? [] : [[sym('role'), sym(entry.role)]]),
    ...(entry.trust === undefined ? [] : [[sym('trust'), sym(entry.trust)]]),
    ...(entry.url === undefined ? [] : [[sym('url'), entry.url]]),
    ...(entry.credential === undefined ? [] : [[sym('credential'), sym(entry.credential)]]),
    ...(entry.default === true ? [[sym('default'), true]] : []),
  ]
}

/**
 * Serialise entries into the documented document.
 *
 * The inverse of {@link parseConnections}: `parseConnections(serialiseConnections(entries))` returns
 * the same entries.
 *
 * @param entries - Entries in display order.
 * @returns The document text.
 */
export function serialiseConnections(entries: readonly ConnectionEntry[]): string {
  const document: Writable = [
    sym('connections'),
    [sym('schema'), 1],
    [sym('entries'), ...entries.map(entryNode)],
  ]
  return `${write(document)}\n`
}

/**
 * Write the connections file.
 *
 * Validates by round-tripping through {@link parseConnections} before touching the
 * disk: the parser is the authority on what a valid store is, and a second copy of
 * those rules here would drift from it. A store it refuses is a store the next
 * launch cannot read, so refusing to write it is the only safe answer.
 *
 * The bytes go to a temporary beside the target and are renamed into place. The
 * connections file is the one thing in the shell a user cannot rebuild, and a
 * crash mid-write must leave the old file whole.
 *
 * @param path - the store's path.
 * @param entries - entries in display order.
 * @throws when the entries would not parse back to themselves.
 */
export function writeConnections(path: string, entries: readonly ConnectionEntry[]): void {
  const text = serialiseConnections(entries)
  // Round-trip rather than re-check: one authority on validity, not two.
  parseConnections(text)
  const temporary = `${path}.tmp`
  writeFileSync(temporary, text, 'utf8')
  renameSync(temporary, path)
}

/** Read the connections file; an absent file means "no connections configured". */
export function readConnections(
  path: string,
  read: (p: string) => string = p => readFileSync(p, 'utf8'),
): ConnectionEntry[] {
  try {
    return parseConnections(read(path))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
}

/**
 * Resolve a credential reference.
 * @returns The secret, `undefined` when the reference names no secret, or a string describing why
 *          it cannot be resolved here (a keyring lookup the shell must perform, a missing variable).
 */
export function resolveCredential(
  reference: string | undefined,
  env: NodeJS.ProcessEnv = process.env,
): { value?: string; unavailable?: string } {
  if (reference === undefined || reference === '') return {}
  if (reference.startsWith('env:')) {
    const name = reference.slice(4).trim()
    if (name === '') return { unavailable: 'credential names an empty environment variable' }
    const value = env[name]
    return value !== undefined && value !== '' ? { value } : { unavailable: `environment variable ${name} is not set` }
  }
  if (reference.startsWith('keyring:')) {
    return { unavailable: `the shell must resolve ${reference} from the OS keyring` }
  }
  return { unavailable: `unsupported credential reference ${reference}` }
}

function isHttpUrl(candidate: string): boolean {
  return /^https?:\/\//i.test(candidate)
}

/**
 * Decide how this window reaches a host.
 * @param options.argv - Process arguments, scanned for `--attach`.
 * @param options.connections - Parsed connections file, in file order.
 * @param options.env - Environment used to resolve credentials.
 */
export function resolveAttachTarget(options: {
  readonly argv: readonly string[]
  readonly connections: readonly ConnectionEntry[]
  readonly env?: NodeJS.ProcessEnv
}): AttachResolution {
  const env = options.env ?? process.env
  const flag = options.argv.indexOf('--attach')
  let chosen: ConnectionEntry | undefined

  if (flag !== -1) {
    const value = options.argv[flag + 1]
    if (value === undefined || value.trim() === '' || value.startsWith('--')) {
      return { kind: 'invalid', reason: '--attach needs a connection id or an http(s) url' }
    }
    const wanted = value.trim()
    if (isHttpUrl(wanted)) {
      // Ad-hoc: the caller named a host directly, so no file entry is required.
      chosen = { id: wanted, kind: 'attach', url: wanted.replace(/\/+$/, '') }
    } else {
      chosen = options.connections.find(entry => entry.id === wanted)
      if (chosen === undefined) return { kind: 'invalid', reason: `no connection named ${wanted}` }
      if (chosen.kind !== 'attach') return { kind: 'invalid', reason: `connection ${wanted} spawns a host; --attach needs an attach entry` }
    }
  } else {
    chosen = options.connections.find(entry => entry.default === true && entry.kind === 'attach')
  }

  if (chosen === undefined) return { kind: 'spawn' }

  const credential = resolveCredential(chosen.credential, env)
  if (credential.unavailable !== undefined) {
    // Fail closed: an unauthenticated window that looks like the owner's is worse than no window.
    return { kind: 'invalid', reason: `${chosen.id}: ${credential.unavailable}` }
  }
  return { kind: 'attach', entry: chosen, ...(credential.value !== undefined ? { token: credential.value } : {}) }
}
