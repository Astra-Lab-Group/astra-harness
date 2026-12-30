import type { Context } from '@deepseek-ai/cordis'
import type { CredentialInfo } from '@astra-lab-group/astra-dsh-credentials'
import type {
  CredentialKey,
  CredentialRecord,
  CredentialRecordEntry,
  CredentialRecordInfo,
  KeyringService,
} from '@astra-lab-group/astra-dsh-keyring'

/** The methods a test may replace to stand in for a store with its own policy. */
export interface KeyringOverrides {
  describe?: (name: string) => Promise<CredentialInfo>
  set?: (name: string, value: string) => Promise<void>
}

/**
 * In-memory keyring for interface and consumer tests: one always-writable
 * `memory` source seeded from plugin config.
 *
 * It is a function plugin rather than a class because the doubles below differ
 * only in which single method refuses; a subclass per refusal would restate the
 * store each time.
 */
export function MemoryKeyring(
  ctx: Context,
  seed: Record<string, string> = {},
  overrides: KeyringOverrides = {},
): void {
  const store = new Map<string, string>(Object.entries(seed))
  const records = new Map<CredentialKey, CredentialRecord>()

  const service = {
    async get(name: string) {
      const value = store.get(name)
      return value === undefined || value.length === 0
        ? undefined
        : { value, source: 'memory' }
    },
    describe: overrides.describe ?? (async (name: string): Promise<CredentialInfo> => {
      const value = store.get(name)
      const configured = value !== undefined && value.length > 0
      return {
        configured,
        ...configured ? { source: 'memory' } : {},
        writable: true,
      }
    }),
    set: overrides.set ?? (async (name: string, value: string): Promise<void> => {
      if (value.length === 0) {
        throw new Error('memory keyring: an empty value cannot be stored; use unset')
      }
      store.set(name, value)
      ctx.emit('keyring/entry-updated', name)
    }),
    async unset(name: string): Promise<void> {
      if (store.delete(name)) ctx.emit('keyring/entry-updated', name)
    },
    async list(): Promise<readonly string[]> {
      return [...store.keys()]
    },
    readRecord: (key: CredentialKey): Promise<CredentialRecord | undefined> => Promise.resolve(records.get(key)),
    describeRecord: (key: CredentialKey): Promise<CredentialRecordInfo> => {
      const stored = records.get(key)
      return Promise.resolve(stored === undefined
        ? { configured: false, writable: true }
        : { configured: true, kind: stored.kind, writable: true })
    },
    listRecords: (): Promise<readonly CredentialRecordEntry[]> =>
      Promise.resolve([...records].map(([key, record]) => ({ key, kind: record.kind }))),
    async modifyRecord(
      key: CredentialKey,
      mutate: (current: CredentialRecord | undefined) => Promise<CredentialRecord | undefined>,
    ): Promise<CredentialRecord | undefined> {
      const current = records.get(key)
      const next = await mutate(current)
      if (next === undefined) return current
      records.set(key, next)
      ctx.emit('keyring/record-updated', key)
      return next
    },
    async deleteRecord(key: CredentialKey): Promise<void> {
      if (records.delete(key)) ctx.emit('keyring/record-updated', key)
    },
  }

  ctx.provide('keyring', service as unknown as KeyringService)
}
