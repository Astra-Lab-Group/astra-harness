import { expect, it } from 'vitest'
import type { ConnectionEntry } from '../src/connections.ts'
import { createConnectionSession } from '../src/connection-session.ts'

/**
 * The connection session: which backend this window shows, and how it changes.
 *
 * The old shape resolved once at startup from argv and captured the answer in a
 * closure. That made "which backend" a launch parameter rather than a state the
 * window has — nothing could change it, and a failed dial could only be reported
 * by not starting.
 *
 * The contract here is deliberately about *state*, not about dialling: the dial
 * itself is the backend controller's job, and what this decides is what the
 * window is *supposed* to be showing and what it is when the last attempt failed.
 */

const alpha: ConnectionEntry = { id: 'alpha', label: 'Alpha', kind: 'attach', url: 'http://127.0.0.1:1' }
const beta: ConnectionEntry = { id: 'beta', label: 'Beta', kind: 'attach', url: 'http://127.0.0.1:2' }

it('starts with the entry the launch chose', () => {
  const session = createConnectionSession({ entries: [alpha, beta], current: alpha })
  expect(session.current()?.id).toBe('alpha')
})

it('switches to another entry, and reports the change', () => {
  const session = createConnectionSession({ entries: [alpha, beta], current: alpha })
  const seen: string[] = []
  session.onChange((entry: ConnectionEntry) => { seen.push(entry.id) })
  session.select('beta')
  expect(session.current()?.id).toBe('beta')
  expect(seen).toEqual(['beta'])
})

it('refuses an id it does not know, without changing the current one', () => {
  // A stale menu or a typo must not leave the window pointing at nothing.
  const session = createConnectionSession({ entries: [alpha, beta], current: alpha })
  expect(() => { session.select('nope') }).toThrow(/no connection named nope/)
  expect(session.current()?.id).toBe('alpha')
})

it('keeps showing the last good entry when a dial fails', () => {
  // "Failed" is a fact about an attempt, not a new state for the window: the
  // window stays on what it was showing so the user can retry or pick again.
  const session = createConnectionSession({ entries: [alpha, beta], current: alpha })
  session.select('beta')
  session.recordFailure('beta', 'connection refused')
  expect(session.current()?.id).toBe('beta')
  expect(session.failureOf('beta')).toBe('connection refused')
})

it('clears a failure once that entry dials again', () => {
  const session = createConnectionSession({ entries: [alpha, beta], current: alpha })
  session.select('beta')
  session.recordFailure('beta', 'connection refused')
  session.recordSuccess('beta')
  expect(session.failureOf('beta')).toBeUndefined()
})

it('re-reads its entries so a newly added connection needs no restart', () => {
  // Config is the source of truth; the session holds a view of it, not a copy
  // taken once at launch.
  const session = createConnectionSession({ entries: [alpha], current: alpha })
  session.setEntries([alpha, beta])
  session.select('beta')
  expect(session.current()?.id).toBe('beta')
})

it('reports whether it is attached to a remote or spawning locally', () => {
  const remote = createConnectionSession({ entries: [alpha], current: alpha })
  expect(remote.mode()).toBe('attach')
  const local = createConnectionSession({ entries: [], current: undefined })
  expect(local.mode()).toBe('spawn')
})

it('survives losing its current entry without inventing a replacement', () => {
  // If the entry was deleted the window is not magically on another backend; the
  // caller decides. Returning undefined is the honest answer.
  const session = createConnectionSession({ entries: [alpha], current: alpha })
  session.setEntries([])
  expect(session.current()).toBeUndefined()
})
