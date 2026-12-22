/**
 * Which backend this window shows, and how that changes.
 *
 * The window used to resolve its backend once, at startup, from argv and a file,
 * and capture the answer in a closure. That made the backend a launch parameter:
 * nothing could change it afterwards, and a failed dial could only be expressed by
 * not starting at all.
 *
 * This holds it as state instead. The dial itself belongs to the backend
 * controller — what lives here is what the window is *supposed* to show, what it
 * is showing, and which attempts failed.
 *
 * Two rules that keep it honest:
 *
 * - A failure is a fact about an attempt, not a new state. The window stays on the
 *   entry it was showing, so the user can retry or choose again; it does not fall
 *   back to some other backend on its own.
 * - Losing the current entry does not promote a replacement. If the entry was
 *   deleted, the honest answer is "nothing", and the caller decides what that
 *   means for the window.
 *
 * @module connection-session
 */
import type { ConnectionEntry } from './connections.ts'

/** What the window shows, and the last attempt at each entry. */
export interface ConnectionSession {
  /** The entry the window should be showing, or undefined when nothing is chosen. */
  current(): ConnectionEntry | undefined
  /** How this window reaches its backend: an existing host, or one it starts. */
  mode(): 'attach' | 'spawn'
  /** Choose an entry by id. Throws when the id is unknown, leaving the state alone. */
  select(id: string): void
  /** Replace the known entries — a reload of the configuration, not a new choice. */
  setEntries(entries: readonly ConnectionEntry[]): void
  /** Record that dialling an entry failed, with the reason to show. */
  recordFailure(id: string, reason: string): void
  /** Record that dialling an entry succeeded, clearing an earlier failure. */
  recordSuccess(id: string): void
  /** The last failure for an entry, if it has not since succeeded. */
  failureOf(id: string): string | undefined
  /** Observe choices as they happen. */
  onChange(listener: (entry: ConnectionEntry) => void): void
}

/**
 * Create the session.
 *
 * @param options - the entries read at launch and the one the launch chose.
 * @returns the mutable connection state for one window.
 */
export function createConnectionSession(options: {
  readonly entries: readonly ConnectionEntry[]
  readonly current: ConnectionEntry | undefined
}): ConnectionSession {
  let entries: readonly ConnectionEntry[] = [...options.entries]
  let current: ConnectionEntry | undefined = options.current
  const failures = new Map<string, string>()
  const listeners: ((entry: ConnectionEntry) => void)[] = []

  return {
    current: () => current,

    mode: () => (current === undefined ? 'spawn' : 'attach'),

    select(id: string): void {
      const chosen = entries.find(entry => entry.id === id)
      if (chosen === undefined) throw new Error(`no connection named ${id}`)
      current = chosen
      for (const listener of listeners) listener(chosen)
    },

    setEntries(next: readonly ConnectionEntry[]): void {
      entries = [...next]
      // A reload of the file is not a choice: `current` is left as it is, even if
      // the entry it names has gone. Replacing it here would silently move the
      // window to a backend the user did not pick.
      const stillKnown = current === undefined
        ? undefined
        : entries.find(entry => entry.id === current?.id)
      if (stillKnown === undefined && current !== undefined) current = undefined
      else current = stillKnown
    },

    recordFailure(id: string, reason: string): void {
      failures.set(id, reason)
    },

    recordSuccess(id: string): void {
      failures.delete(id)
    },

    failureOf: (id: string) => failures.get(id),

    onChange(listener: (entry: ConnectionEntry) => void): void {
      listeners.push(listener)
    },
  }
}
