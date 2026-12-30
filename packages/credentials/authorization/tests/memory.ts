import type { Context } from '@deepseek-ai/cordis'
import type {
  CredentialKey,
  CredentialRecord,
  CredentialRecordEntry,
  CredentialRecordInfo,
  KeyringService,
} from '@astra-lab-group/astra-dsh-keyring'

/**
 * In-memory keyring for the authorization suite. Only the record half is
 * exercised — the seam's whole interest in this service is whether a flow left
 * a record behind — so the reference half answers "nothing stored".
 */
// TODO: near-duplicate of the record half of
// packages/api/settings-controller/tests/memory.ts; fold both into a shared
// test-support double when a third suite needs one.
export function MemoryKeyring(ctx: Context): void {
  const records = new Map<CredentialKey, CredentialRecord>()

  const service = {
    async get(): Promise<undefined> {
      return undefined
    },
    async describe(): Promise<{ configured: false; writable: true }> {
      return { configured: false, writable: true }
    },
    async set(): Promise<void> {},
    async unset(): Promise<void> {},
    async list(): Promise<readonly string[]> {
      return []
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
