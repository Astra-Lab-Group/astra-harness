/**
 * The views of whichever window is meant.
 *
 * The shell kept eight module-level bindings - host, rail, menu, scrim, manager, the
 * overlay stack - and every access read them directly. That is correct for one window
 * and becomes wrong the moment a second exists: the bindings hold whichever window
 * created them last, so a handler in the first window would check its own request
 * against the second window's rail.
 *
 * Moving the bindings into the per-window record is the fix, but moving seventy call
 * sites with it is the risk. This module is what lets the call sites stay as they are:
 * they asked for "the rail" and meant "the rail of the window I am acting on", and a
 * resolver over the registry answers that question from where the answer actually
 * lives.
 *
 * @module window-views
 */

/**
 * What a record holds that a view lookup reads.
 *
 * The members are generic so the same lookup serves a test double made of plain
 * objects and the application's own record, which carries real views. Declaring them
 * `unknown` would serve the spec and break the record: `unknown` cannot be assigned to
 * `HostView`, and eight such errors are the compiler saying the types were avoided
 * rather than expressed.
 */
export interface ViewRecord<
  H = { readonly webContents: { readonly id: number } },
  R = unknown,
  M = unknown,
  S = unknown,
  P = unknown,
  O = unknown,
> {
  readonly id: number
  readonly window: { isDestroyed(): boolean }
  readonly host: H
  readonly rail: R
  readonly menu: M
  readonly scrim: S
  readonly manager: P
  readonly overlay: O
}

/** An incoming event, reduced to the member a lookup needs. */
export interface ViewSender {
  readonly sender?: { id: number }
}


/**
 * The webContents ids of every view a record holds.
 *
 * The host page plus the three shell surfaces. A sender that is one of these belongs to
 * the record; anything else - a guest page, a forged id - belongs to none.
 *
 * The two shapes are because the page exposes `webContents` directly while the shell
 * surfaces wrap it in `view`. Both are read through one function: it is the same
 * question asked of four fields, and a caller should not have to know which field is
 * which shape.
 */
const viewIds = (record: ViewRecord): number[] => {
  const ids: number[] = []
  const read = (member: unknown): number | undefined => {
    const container = member as { view?: { webContents?: { id?: number } }; webContents?: { id?: number } } | undefined
    return container?.view?.webContents?.id ?? container?.webContents?.id
  }
  for (const member of [record.host, record.rail, record.menu, record.scrim, record.manager]) {
    const id = read(member)
    if (typeof id === 'number') ids.push(id)
  }
  return ids
}

/** The views of one window, carrying whatever types the record holds. */
export type WindowViews<V extends ViewRecord = ViewRecord> = Pick<V, 'host' | 'rail' | 'menu' | 'scrim' | 'manager' | 'overlay'>

/**
 * The views of the window an event came from, or of the newest window when it did not
 * come from one.
 *
 * @param event - the incoming event, or undefined for a shell-initiated action.
 * @param records - every window record, in creation order.
 * @returns that window's views, or undefined when the rule finds none.
 *
 * @remarks Returning undefined rather than the newest window's views is deliberate.
 * A caller that receives undefined must handle it; one handed "whichever existed" would
 * act on a window the operator is not looking at, and the difference is invisible until
 * there are two windows.
 */
export function viewsOf<V extends ViewRecord>(
  event: ViewSender | undefined,
  records: readonly V[],
): WindowViews<V> | undefined {
  const live = records.filter(record => !record.window.isDestroyed())
  const senderId = event?.sender?.id
  // Any of the window's views, not only its page: an event from the rail, the menu or
  // the manager identifies a window just as well as one from the host page does.
  // Matching only the page sent those replies to `undefined` - logged as
  // `rows=2 from=6 to=none`, two rows delivered to nothing.
  const record = senderId === undefined
    ? live.at(-1)
    : live.find(candidate => viewIds(candidate).includes(senderId))
  if (record === undefined) return undefined
  return {
    host: record.host,
    rail: record.rail,
    menu: record.menu,
    scrim: record.scrim,
    manager: record.manager,
    overlay: record.overlay,
  }
}
