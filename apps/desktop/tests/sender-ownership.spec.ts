import { expect, it } from 'vitest'

/**
 * Whose request an IPC event is.
 *
 * `docs/design/desktop-chrome.md` §5.6: the shell checks whether an event arrived on
 * a page it owns before acting on it. Written against one window, that compared the
 * sender to "the newest window's host page" - correct while there is one window, and
 * rejecting every request from a second one.
 *
 * The question changes shape, and the difference is the whole point:
 *
 *   before  "is this the host page?"         one window, one host page
 *   after   "does this sender own a window?"  any window's host page
 *
 * Ownership is per window. A page belonging to *this* window may act on *this*
 * window; a page belonging to another window may not. The old check could not express
 * the second half, which is why a second window's requests would have been rejected
 * rather than merely redirected.
 *
 * @module sender-ownership
 */

const { ownedBy, isOwnedSender } = await import('../src/sender-ownership.ts')

/** A stand-in window record: the registry stores these, and a check reads two fields. */
const rec = (webContentsId: number, mainFrame: { readonly url: string } | null = { url: 'astra://app/' }, destroyed = false) => ({
  window: { isDestroyed: () => destroyed },
  host: { webContents: { id: webContentsId, mainFrame } },
})

it('finds the window whose page sent the event', () => {
  const first = rec(11)
  const second = rec(22)
  expect(ownedBy({ sender: { id: 22 } }, [first, second])).toBe(second)
})

it('finds nothing for a sender no window owns', () => {
  // A guest page, a preload from another origin, a forged id. None of them may act.
  expect(ownedBy({ sender: { id: 99 } }, [rec(11), rec(22)])).toBeUndefined()
})

it('ignores a window that is already destroyed', () => {
  // A record can outlive its window between destruction and the next sweep. Treating
  // it as the owner would answer for a window that no longer exists.
  const gone = rec(11, { url: 'astra://app/' }, true)
  expect(ownedBy({ sender: { id: 11 } }, [gone])).toBeUndefined()
})

it('accepts a second window, which the previous check could not', () => {
  // The regression this module exists for. "The newest window's host page" rejected
  // every request from any window but the newest.
  const first = rec(11)
  const second = rec(22)
  expect(isOwnedSender({ sender: { id: 11 } }, [first, second])).toBe(true)
})

it('rejects an event from a frame that is not the window main frame', () => {
  const mainFrame = { url: 'astra://app/' }
  const record = rec(11, mainFrame)
  // An iframe inside our own page owns no window. Identity is the test: the sender
  // frame is the window's main frame only when it is that same object.
  const iframe = { url: 'astra://app/embedded' }
  expect(isOwnedSender({ sender: { id: 11 }, senderFrame: iframe }, [record])).toBe(false)
  expect(isOwnedSender({ sender: { id: 11 }, senderFrame: mainFrame }, [record])).toBe(true)
})

it('treats a missing frame check as a page-level answer, and a null as no frame at all', () => {
  const record = rec(11, { url: 'astra://app/' })
  // Absent: the caller did not ask about frames, so the page answer stands.
  expect(isOwnedSender({ sender: { id: 11 } }, [record])).toBe(true)
  // Null: the event arrived on no frame, so it cannot be the window's main frame.
  expect(isOwnedSender({ sender: { id: 11 }, senderFrame: null }, [record])).toBe(false)
})

it('never accepts an unowned sender, even on a plausible frame', () => {
  const record = rec(11, { url: 'astra://app/' })
  expect(isOwnedSender({ sender: { id: 99 }, senderFrame: record.host.webContents.mainFrame }, [record])).toBe(false)
})
