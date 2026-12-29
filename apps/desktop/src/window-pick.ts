/**
 * Which window a shell-wide decision means.
 *
 * `docs/design/desktop-chrome.md` §7.1 says every window is a peer: none is
 * distinguished by creation order, none survives the others. That is a statement
 * about authority, not about bookkeeping. Some shell-wide decisions still need one
 * window to act on - where to open a directory picker, which window a menu command
 * applies to - and the honest way to pick is to name the rule that picked it.
 *
 * The version this replaces picked by accident: the shell kept one `mainWindow`
 * binding and every one of those decisions read it, which was correct only while
 * exactly one window existed.
 *
 * @module window-pick
 */

/** A window, reduced to what a selection rule reads. */
export interface PickableWindow {
  readonly id: number
  isDestroyed(): boolean
  isFocused(): boolean
}

/**
 * The shape a caller holds: a record whose `.window` is the one that must be
 * picked. `ShellWindowRegistry` stores these, and the rule never needs the rest.
 */
export interface WindowRecord<W extends PickableWindow = PickableWindow> {
  readonly window: W
}

/** The rules, each answering a different question. */
export type PickRule =
  /** The window whose page asked. Always right when there is a sender. */
  | 'sender'
  /** The most recently created window, for shell-initiated actions. */
  | 'newest'
  /** The window the operator is in, for an OS-level request. */
  | 'focused'

/** What a caller knows when it asks. */
export interface PickRequest<R extends WindowRecord> {
  readonly rule: PickRule
  /** The record whose page asked, when the rule is `sender`. */
  readonly from?: R
  /** Every window record, in creation order. */
  readonly windows: readonly R[]
}

/**
 * Pick the window a rule names.
 *
 * A caller that receives `undefined` must handle it. That is deliberate: a caller
 * given "whichever existed" would act on a window the user is not looking at, and
 * the difference between the two is invisible until there are two windows.
 *
 * @param request - the rule and the windows it ranges over.
 * @returns the chosen window, or undefined when the rule finds none.
 */
export function pickWindow<R extends WindowRecord>(request: PickRequest<R>): R['window'] | undefined {
  const records = request.windows.filter(record => !record.window.isDestroyed())
  if (request.rule === 'sender') {
    // A destroyed sender is no sender; falling through to another rule would answer a
    // question about one window with a different window.
    return request.from !== undefined && !request.from.window.isDestroyed() ? request.from.window : undefined
  }
  if (request.rule === 'focused') {
    return records.find(record => record.window.isFocused())?.window
  }
  return records.at(-1)?.window
}
