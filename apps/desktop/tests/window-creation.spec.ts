import { expect, it } from 'vitest'

/**
 * The two ways a window can come into existence.
 *
 * `docs/design/desktop-chrome.md` §7.2: a window appears in exactly two ways - launch
 * resolves a connection, and `openInNewWindow(id)` loads a chosen entry. Nothing else
 * creates one. An unreachable entry creates nothing, so a failed dial leaves no window
 * behind rather than a blank one.
 *
 * What this module decides is therefore *when* a window is worth making, not how one
 * is made. That is the part worth testing: the shape of a window is Electron's, but
 * "should there be a window here" is a rule, and getting it wrong shows up as a window
 * that opens and does nothing.
 *
 * @module window-creation
 */

const { decideWindow } = await import('../src/window-creation.ts')

/** A stand-in entry: the only thing the rule reads is whether it can be dialled. */
const entry = (id: string, reachable = true) => ({ id, reachable })

it('opens a window for a reachable entry', () => {
  expect(decideWindow({ source: 'menu', entry: entry('bc01') })).toEqual({ kind: 'open', id: 'bc01' })
})

it('opens nothing for an unreachable entry', () => {
  // The failure the rule exists for: dialling does not resolve, and a window opened
  // anyway would sit there with nothing to show.
  expect(decideWindow({ source: 'menu', entry: entry('gone', false) })).toEqual({ kind: 'none', reason: 'unreachable' })
})

it('opens nothing when there is no entry at all', () => {
  expect(decideWindow({ source: 'menu', entry: undefined })).toEqual({ kind: 'none', reason: 'no-entry' })
})

it('opens the launch window only when launch resolved something', () => {
  expect(decideWindow({ source: 'launch', entry: entry('bc01') })).toEqual({ kind: 'open', id: 'bc01' })
  // Launch resolving nothing means no window, not a window with no connection.
  expect(decideWindow({ source: 'launch', entry: undefined })).toEqual({ kind: 'none', reason: 'no-entry' })
})

it('refuses a second window for the entry the caller already shows', () => {
  // "Open in a new window" on the row this window is already on is not a new window
  // for a different backend - it is the same backend twice, which the menu should offer
  // as a switch instead. Creating it anyway would be a window that adds nothing.
  expect(decideWindow({ source: 'menu', entry: entry('bc01'), currentId: 'bc01' })).toEqual({
    kind: 'none',
    reason: 'already-open',
  })
})
