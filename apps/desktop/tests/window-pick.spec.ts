import { expect, it } from 'vitest'

/**
 * Which window a shell-wide decision means.
 *
 * `docs/design/desktop-chrome.md` §7.1: every window is a peer - none is
 * distinguished by creation order, none survives the others. That is a statement
 * about *authority*, not about *bookkeeping*: some shell-wide decisions still need one
 * window to act on, and the honest way to pick is to say which rule picked it.
 *
 * Three rules, in order, and a caller that needs a fourth should say so:
 *
 *   `sender`   the window whose page asked - always right when there is a sender
 *   `newest`   the window most recently created, for shell-initiated actions
 *   `focused`  the window the operator is in, for OS-level requests
 *
 * What this module exists to prevent is the fourth case that used to exist by
 * accident: "whichever window `mainWindow` happens to hold".
 */

const { pickWindow } = await import('../src/window-pick.ts')

/** A stand-in record: the registry stores these, and the rule reads only `.window`. */
const rec = (id: number, focused = false) => ({
  window: { id, isDestroyed: () => false, isFocused: () => focused },
})

it('prefers the window whose page asked', () => {
  const a = rec(1)
  const b = rec(2)
  expect(pickWindow({ rule: 'sender', from: b, windows: [a, b] })?.id).toBe(2)
})

it('falls back to the newest window when no sender asked', () => {
  const a = rec(1)
  const b = rec(2)
  // Shell-initiated: a menu command, a tray click. Still needs one window, and the
  // newest is the one the operator just did something in.
  expect(pickWindow({ rule: 'newest', windows: [a, b] })?.id).toBe(2)
})

it('prefers the focused window for an OS-level request', () => {
  const a = rec(1)
  const b = rec(2, true)
  expect(pickWindow({ rule: 'focused', windows: [a, b] })?.id).toBe(2)
})

it('returns nothing rather than a wrong window when the rule finds none', () => {
  // A caller that gets `undefined` must handle it; a caller given "whichever
  // existed" would act on a window the user is not looking at.
  expect(pickWindow({ rule: 'focused', windows: [rec(1)] })).toBeUndefined()
  expect(pickWindow({ rule: 'newest', windows: [] })).toBeUndefined()
})

it('ignores a destroyed window even when it is newest', () => {
  const dead = { window: { id: 9, isDestroyed: () => true, isFocused: () => false } }
  const live = rec(1)
  expect(pickWindow({ rule: 'newest', windows: [live, dead] })?.id).toBe(1)
})

it('refuses a destroyed sender rather than answering for another window', () => {
  // The alternative silently answers a question about one window with a different
  // one, which is indistinguishable from correct until two windows exist.
  const dead = { window: { id: 9, isDestroyed: () => true, isFocused: () => false } }
  expect(pickWindow({ rule: 'sender', from: dead, windows: [rec(1)] })).toBeUndefined()
})
