/**
 * Which window a shell surface belongs to.
 *
 * `ownedBy` answers "which window does this sender belong to", and it answers by
 * matching the sender against the window's *host* page. That is right for a request that
 * comes from the host page - a directory picker, a context menu, a title bar - and wrong
 * for one that comes from a shell surface, because the rail, the menu and the manager are
 * separate views with their own webContents.
 *
 * The difference is not academic. An assertion written as
 * `event.sender !== ownedBy(event, windows)?.manager.view.webContents` can never be
 * satisfied: `ownedBy` finds no window for a manager sender, so the right-hand side is
 * undefined and the comparison holds for every event. The handler returns early, the
 * panel draws no rows, and nothing is logged - a total failure that looks like an empty
 * list.
 *
 * This resolves against the surface the caller names, so "is this sender the manager of
 * some window" is answerable, and the answer is per window: one window's manager cannot
 * speak for another's.
 *
 * @module surface-ownership
 */

/** The surfaces a window owns, each with its own webContents. */
export interface SurfaceRecord {
  readonly window: { isDestroyed(): boolean }
  readonly host: { readonly webContents: { readonly id: number } }
  readonly rail: { readonly view: { readonly webContents: { readonly id: number } } }
  readonly menu: { readonly view: { readonly webContents: { readonly id: number } } }
  readonly manager: { readonly view: { readonly webContents: { readonly id: number } } }
}

/** Which surface a caller is asking about. */
export type SurfaceName = 'host' | 'rail' | 'menu' | 'manager'

/** An incoming event, reduced to the member a lookup needs. */
export interface SurfaceSender {
  readonly sender: { readonly id: number }
}

/** The webContents id of a named surface, for a record that has it. */
const surfaceId = (record: SurfaceRecord, name: SurfaceName): number =>
  name === 'host' ? record.host.webContents.id : record[name].view.webContents.id

/**
 * Find the window whose named surface sent an event.
 *
 * @param event - the incoming event.
 * @param records - every window record, in creation order.
 * @param name - the surface the caller expects the sender to be.
 * @returns the record that owns it, or undefined if none does.
 *
 * @remarks A destroyed window's views cannot send, but a record can outlive it between
 * destruction and the next sweep; filtering keeps the result honest.
 */
export function ownedSurface<S extends SurfaceSender, W extends SurfaceRecord>(
  event: S,
  records: readonly W[],
  name: SurfaceName,
): W | undefined {
  return records.find(record => !record.window.isDestroyed() && surfaceId(record, name) === event.sender.id)
}
