/**
 * Whose request this is.
 *
 * `docs/design/desktop-chrome.md` §5.6: the shell checks whether an event arrived on
 * a page it owns before acting on it. Written against a single window, that compared
 * the sender to "the newest window's host page" - correct while there is one window,
 * and rejecting every request from a second one.
 *
 * The question changes shape, and the difference is the whole point:
 *
 *   before  "is this the host page?"          one window, one host page
 *   after   "does this sender own a window?"  any window's host page
 *
 * Ownership is per window. A page belonging to *this* window may act on *this*
 * window; a page belonging to another window may not. The old check could not express
 * the second half, which is why a second window's requests would have been rejected
 * rather than merely redirected.
 *
 * @module sender-ownership
 */

/** The record the registry holds for one window, reduced to what a check reads. */
export interface OwnedWindow {
  readonly window: { isDestroyed(): boolean }
  readonly host: {
    readonly webContents: {
      id: number
      readonly mainFrame: { readonly url: string } | null
    }
  }
}

/** An incoming IPC event, reduced to what a check reads. */
export interface Sender {
  readonly sender: { id: number }
  /** The frame the event arrived on, when the caller checked one. */
  readonly senderFrame?: { readonly url: string } | null
}

/**
 * Find the window whose host page sent an event.
 *
 * @param event - the incoming event.
 * @param windows - every window record, in creation order.
 * @returns the record that owns the sender, or undefined if none does.
 *
 * @remarks A destroyed window's page cannot send, but a record can outlive it between
 * destruction and the next sweep; filtering keeps the result honest.
 */
export function ownedBy<S extends Sender, W extends OwnedWindow>(event: S, windows: readonly W[]): W | undefined {
  return windows.find(record => !record.window.isDestroyed() && record.host.webContents.id === event.sender.id)
}

/**
 * Whether an event arrived on the page of one of the windows, and on its main frame.
 *
 * Both halves are needed. The first says the page is ours; the second says it spoke
 * as the window rather than from an iframe, which is what lets a page act on the
 * window it belongs to. `senderFrame` being absent means the caller did not check a
 * frame, and the page-level answer stands.
 *
 * @param event - the incoming event.
 * @param windows - every window record.
 * @returns true when any window owns the sender on its main frame.
 */
export function isOwnedSender<S extends Sender, W extends OwnedWindow>(event: S, windows: readonly W[]): boolean {
  const record = ownedBy(event, windows)
  if (record === undefined) return false
  // No frame given means the caller checked the page only, and the page-level answer
  // stands. A null frame is a different thing: the event did not arrive on a frame at
  // all, so it cannot be the window's main frame.
  if (event.senderFrame === undefined) return true
  if (event.senderFrame === null) return false
  // Identity, not a field. The sender frame and the window's main frame are the same
  // object when the event came from that window's own page, which is the condition
  // this check exists to express.
  return event.senderFrame === record.host.webContents.mainFrame
}
