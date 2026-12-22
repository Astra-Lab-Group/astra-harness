/**
 * The only writer of the connections file.
 *
 * Every path that persists connections goes through here, so two callers cannot interleave a
 * read-modify-write: the lock serialises them, and the atomic replace means a crash mid-write
 * leaves the previous document intact rather than a truncated one.
 *
 * @module connections-store
 */
import { withFileLock, writeFileAtomic } from '@deepseek-ai/dsh-atomic-write'
import {
  defaultConnectionsPath,
  parseConnections,
  serialiseConnections,
  type ConnectionEntry,
} from './connections.js'
import { readFileSync } from 'node:fs'

/** Options shared by every operation. */
export interface ConnectionsStoreOptions {
  /** File to operate on; defaults to the shell's path. */
  path?: string
  /** Mode of the written file. Owner-only: the file names endpoints and credential references. */
  mode?: number
}

function resolvePath(options: ConnectionsStoreOptions): string {
  return options.path ?? defaultConnectionsPath()
}

/** Read the entries, treating an absent file as no entries. */
export function loadConnections(options: ConnectionsStoreOptions = {}): ConnectionEntry[] {
  const path = resolvePath(options)
  try {
    return parseConnections(readFileSync(path, 'utf8'))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
}

/**
 * Apply a change to the entries under the file lock.
 *
 * The updater receives the current entries and returns the next ones; returning the same array
 * leaves the file untouched. This is the only supported way to modify the file — a caller that
 * writes the document itself reintroduces the interleaving this exists to prevent.
 *
 * @param update - Pure function from current entries to next entries.
 * @param options - File path and mode.
 * @returns The entries after the update.
 */
export async function updateConnections(
  update: (entries: readonly ConnectionEntry[]) => readonly ConnectionEntry[],
  options: ConnectionsStoreOptions = {},
): Promise<ConnectionEntry[]> {
  const path = resolvePath(options)
  return withFileLock(path, async () => {
    const current = loadConnections({ ...options, path })
    const next = [...update(current)]
    const changed = next.length !== current.length
      || next.some((entry, index) => JSON.stringify(entry) !== JSON.stringify(current[index]))
    if (!changed) return current
    // Validate the document before it reaches the disk. A write that the reader
    // would reject must fail here, not on the next launch.
    const text = serialiseConnections(next)
    parseConnections(text)
    await writeFileAtomic(path, text, { mode: options.mode ?? 0o600 })
    return next
  })
}

/** Add or replace one entry by id. */
export async function saveEntry(
  entry: ConnectionEntry,
  options: ConnectionsStoreOptions = {},
): Promise<ConnectionEntry[]> {
  return updateConnections(
    entries => (entries.some(existing => existing.id === entry.id)
      ? entries.map(existing => (existing.id === entry.id ? entry : existing))
      : [...entries, entry]),
    options,
  )
}

/** Remove one entry by id. Removing the last entry is a legal state. */
export async function removeEntry(id: string, options: ConnectionsStoreOptions = {}): Promise<ConnectionEntry[]> {
  return updateConnections(entries => entries.filter(entry => entry.id !== id), options)
}

/**
 * Mark one entry as the launch default, clearing the mark on every other.
 *
 * This is an entry edit, not something a switch performs: `default` is the target the operator
 * declares for the next launch, and a click that switched a window must not quietly rewrite it.
 */
export async function setDefault(id: string, options: ConnectionsStoreOptions = {}): Promise<ConnectionEntry[]> {
  return updateConnections(
    entries => entries.map(({ default: _ignored, ...rest }) => (rest.id === id ? { ...rest, default: true } : rest)),
    options,
  )
}
