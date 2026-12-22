/**
 * Move the default marker to a chosen entry.
 *
 * The store refuses a document with two defaults, so marking one is not an assignment -
 * it is a move: exactly one entry ends up marked, and which one is the whole question.
 * Getting it wrong produces a file the parser rejects, which is the failure this exists
 * to prevent: the manager saves, the next read throws, and the connection list comes back
 * empty with an error in the log.
 *
 * It is pure because the rule has no dependencies. Given entries and an id, the result is
 * determined; the file write, the IPC channel and the button are all downstream of a
 * decision that can be checked without any of them.
 *
 * Two outcomes return the input array itself rather than a copy, which lets a caller skip
 * the write entirely - a write that changes nothing is still a rewrite of the file, and a
 * crash mid-write is a risk taken for no effect.
 *
 * @module mark-default
 */

/** What the rule reads from an entry. */
export interface Defaultable {
  readonly id: string
  readonly default?: boolean | undefined
}

/**
 * Mark `id` as the default, clearing whichever entry held it.
 *
 * @param entries - the current entries, in file order.
 * @param id - the entry to mark.
 * @returns the entries with exactly one default, or `entries` unchanged when the marker
 *          would not move.
 *
 * @remarks Order and identity are preserved: this list is written back to the file, so a
 * rewrite that reordered or renamed entries would be a destructive save. An unknown id
 * leaves the list alone rather than guessing - a stale row means the file changed under
 * the panel, and marking the wrong entry is worse than doing nothing.
 */
export function markDefault<T extends Defaultable>(entries: readonly T[], id: string): readonly T[] {
  const target = entries.find(entry => entry.id === id)
  if (target === undefined) return entries
  if (target.default === true) return entries
  // A copy, so the caller's array is never mutated in place - the caller may be holding
  // the state it is about to replace.
  return entries.map(entry => (entry.id === id ? { ...entry, default: true } : { ...entry, default: false }))
}
