/**
 * Whether there should be a window here.
 *
 * `docs/design/desktop-chrome.md` §7.2: a window comes into existence in exactly two
 * ways - launch resolving a connection, and `openInNewWindow(id)` loading a chosen
 * entry. Nothing else creates one. An unreachable entry creates nothing, so a failed
 * dial leaves no window behind rather than a blank one.
 *
 * The rule lives apart from the shape. How a window is built is Electron's business
 * and is not testable without one; whether a window is worth building at all is a
 * decision with a right answer, and the failure it prevents is specific: a window
 * opens, has nothing to show, and the operator waits for a backend that was never
 * dialled.
 *
 * @module window-creation
 */

/** Where the request came from. Both are listed in §7.2; nothing else creates a window. */
export type WindowSource =
  /** The application resolved a connection at startup. */
  | 'launch'
  /** The operator chose an entry from the connection menu. */
  | 'menu'

/** The entry a window would be opened for, as the rule reads it. */
export interface CreationEntry {
  readonly id: string
  /** Whether the entry can be dialled right now. */
  readonly reachable: boolean
}

/** What the caller asked for. */
export interface CreationRequest {
  readonly source: WindowSource
  readonly entry: CreationEntry | undefined
  /**
   * The entry the requesting window already shows, when it is a menu request.
   *
   * Absent on launch, where nothing is showing yet.
   */
  readonly currentId?: string | undefined
}

/** A window should be created for this entry. */
export interface OpenWindow {
  readonly kind: 'open'
  readonly id: string
}

/** No window should be created, and why. */
export interface NoWindow {
  readonly kind: 'none'
  readonly reason: 'unreachable' | 'no-entry' | 'already-open'
}

/** The decision, either way. */
export type WindowDecision = OpenWindow | NoWindow

/**
 * Decide whether a window should be created.
 *
 * @param request - the source and the entry it resolved to.
 * @returns open for a reachable entry, otherwise none with the reason.
 *
 * @remarks `already-open` is a menu-only outcome. A request for the entry the caller
 * already shows is a switch, not a second window, and the menu should offer it as one;
 * opening a duplicate would be a window that adds nothing.
 */
export function decideWindow(request: CreationRequest): WindowDecision {
  const { entry } = request
  if (entry === undefined) return { kind: 'none', reason: 'no-entry' }
  // The check order matters: an unreachable entry is not the same as a duplicate, and
  // reporting it as one would hide that the entry could not be dialled at all.
  if (!entry.reachable) return { kind: 'none', reason: 'unreachable' }
  if (request.source === 'menu' && request.currentId === entry.id) {
    return { kind: 'none', reason: 'already-open' }
  }
  return { kind: 'open', id: entry.id }
}
