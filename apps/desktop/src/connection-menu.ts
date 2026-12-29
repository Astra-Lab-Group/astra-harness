/**
 * The connection menu's behaviour, kept out of the DOM.
 *
 * What the menu may do is decided here: which rows appear, what each row
 * offers, and what closes the menu. A renderer only draws what these functions
 * return — which is what makes the close paths testable without one.
 *
 * See `docs/design/desktop-chrome.md` §4.
 *
 * @module connection-menu
 */
import type { ConnectionEntry } from './connections.ts'

/** What a row can do. Opening a new window is lossless; switching reloads. */
export type MenuAction = 'open-in-new-window' | 'switch-in-window'

/** A row's reachability, as far as the menu knows. */
export type RowState = 'ready' | 'unreachable'

/** One drawn row. */
export interface MenuRow {
  readonly id: string
  readonly label: string
  readonly state: RowState
  /** A short reason, shown when `state` is not `ready`. */
  readonly detail?: string
  /** Always true: an unreachable backend is shown, never hidden. */
  readonly visible: true
  /** The lossless action, so it is the row's default. */
  readonly primary: MenuAction
  /** The action that loses the page's state. */
  readonly secondary: MenuAction
}

/** The menu's own state, and what it implies for the page behind it. */
export interface MenuState {
  readonly open: boolean
  readonly scrimVisible: boolean
  readonly hostInteractive: boolean
}

/** Shown before a switch, because the reload discards the page. */
export const SWITCH_WARNING = 'Switching reloads this window: drafts and scroll position are lost.'

/**
 * Build the rows for a set of entries.
 *
 * @param entries - the configured connections, in file order.
 * @param options - known failures, keyed by id.
 * @returns one row per entry, in the same order.
 */
export function menuRows(
  entries: readonly ConnectionEntry[],
  options: { unreachable?: ReadonlyMap<string, string> } = {},
): MenuRow[] {
  return entries.map((entry) => {
    const reason = options.unreachable?.get(entry.id)
    const row: MenuRow = {
      id: entry.id,
      label: entry.label ?? entry.id,
      state: reason === undefined ? 'ready' : 'unreachable',
      ...(reason === undefined ? {} : { detail: reason }),
      visible: true,
      primary: 'open-in-new-window',
      secondary: 'switch-in-window',
    }
    return row
  })
}

/** Whether a dismissal source closes the menu. All of them do. */
export function closesOn(source: 'scrim' | 'escape' | 'choose'): boolean {
  return source === 'scrim' || source === 'escape' || source === 'choose'
}

/**
 * The menu's state and its effect on the page.
 *
 * Both halves are required: covering without intercepting lets clicks reach the
 * page, and intercepting without covering makes it inert for no visible reason.
 *
 * @param open - whether the menu is showing.
 * @returns the scrim and interactivity state that goes with it.
 */
export function menuState(open: boolean): MenuState {
  return { open, scrimVisible: open, hostInteractive: !open }
}
