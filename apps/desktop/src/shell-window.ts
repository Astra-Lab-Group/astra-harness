/**
 * One window's share of the shell.
 *
 * The shell used to hold a single `mainWindow` binding plus five loose bindings
 * beside it - host view, rail, menu, backend, connection session - all in one
 * closure. That works exactly until a second window exists, because every one of
 * those is per-backend state that must not be observed by another window.
 *
 * This record makes the boundary explicit: what is in here is per-window, and
 * what is not in here is application-wide. It exists before the second window so
 * the migration can be reviewed in two steps - first moving state into the
 * record with one window still, then allowing more than one.
 *
 * See `docs/design/desktop-chrome.md` §7.6.
 *
 * @module shell-window
 */
import type { BrowserWindow, WebContents } from 'electron'
import type { MenuView } from './menu-view.ts'
import type { RailView } from './rail-view.ts'
import type { ScrimView } from './scrim-view.ts'
import type { ManagerView } from './manager-view.ts'
import type { OverlayStack } from './overlay-stack.ts'
import type { HostView } from './host-view.ts'
import type { DesktopBackendController, DesktopBackendHost } from './backend-controller.ts'
import type { ConnectionSession } from './connection-session.ts'

/** Everything one window owns; nothing here is shared with another window. */
export interface ShellWindow {
  /** The native window. */
  readonly window: BrowserWindow
  /** The record's identity in the registry. */
  readonly id: number
  /** The host page's view, created with the window and never reassigned. */
  readonly host: HostView
  /** The rail, owned by the shell rather than the page. */
  readonly rail: RailView
  /** The connection menu, a third native surface beside the rail. */
  readonly menu: MenuView
  /** The mask that dims the page beneath an overlay. */
  readonly scrim: ScrimView
  /** The connection manager panel, which the mask covers the page for. */
  readonly manager: ManagerView
  /** The sequence that opens and closes the surfaces above the page. */
  readonly overlay: OverlayStack
  /** The backend this window renders; stopping it must not affect another. */
  backend: DesktopBackendController<DesktopBackendHost>
  /** Which connection this window currently shows. */
  connectionSession: ConnectionSession
  /** In-flight navigation, used to suppress duplicate loads of one URL. */
  navigation: { readonly url: string; readonly promise: Promise<void> } | undefined
  /** Whether this window's menu is open. Two windows may each have one open. */
  menuOpen: boolean
  /** Release the record's resources before it leaves the registry. */
  dispose(): void
}

/**
 * Sender-to-window resolution.
 *
 * A host page lives in a `WebContentsView`, so IPC from it arrives from a
 * `webContents` that is not the window's own. A handler therefore cannot hold a
 * window reference and compare - it asks this registry which window a sender
 * belongs to. Keeping the mapping in one place means a handler cannot forget the
 * indirection and act on whichever window happened to be created first.
 */
export class ShellWindowRegistry {
  private readonly byId = new Map<number, ShellWindow>()

  /** Register a window record. */
  add(record: ShellWindow): void {
    this.byId.set(record.id, record)
  }

  /** Remove a window record by id. */
  remove(id: number): void {
    this.byId.delete(id)
  }

  /** Every open record, in creation order. */
  all(): readonly ShellWindow[] {
    return [...this.byId.values()]
  }

  /** How many windows are open. */
  get size(): number {
    return this.byId.size
  }

  /** The record owning a host `webContents`, or undefined for an unowned sender. */
  forHost(webContents: WebContents | undefined): ShellWindow | undefined {
    if (webContents === undefined) return undefined
    for (const record of this.byId.values()) {
      if (record.host.webContents === webContents) return record
      // A window whose host page has not attached yet still owns its own
      // webContents, so a sender that is the window's document belongs to it.
      if (record.window.webContents === webContents) return record
    }
    return undefined
  }

  /** The record owning a rail or menu surface, for shell-chrome IPC. */
  forSurface(webContents: WebContents | undefined): ShellWindow | undefined {
    if (webContents === undefined) return undefined
    for (const record of this.byId.values()) {
      if (record.rail.view.webContents === webContents) return record
      if (record.menu.view.webContents === webContents) return record
    }
    return undefined
  }

  /** The most recently created record, for shell-wide decisions that need one. */
  last(): ShellWindow | undefined {
    const records = this.all()
    return records.at(-1)
  }
}
