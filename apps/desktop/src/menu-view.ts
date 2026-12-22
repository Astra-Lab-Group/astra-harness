/**
 * The connection menu, as a native surface over the host page.
 *
 * A third `WebContentsView`. It cannot live in the rail — that is 48px — and it
 * must not live in the host document, which the host owns and replaces. Because
 * it is a native view, the page behind it is hidden while the menu is open
 * (`HostView.setInteractive(false)`), so there is no overlay to fight with.
 *
 * The menu never covers the rail: the button that opened it stays reachable, so
 * the user can close it the same way they opened it.
 *
 * See `docs/design/desktop-chrome.md` §4.
 *
 * @module menu-view
 */
import { WebContentsView, type BrowserWindow } from 'electron'
import { CONNECTIONS_RAIL_WIDTH, type ContentSize } from './window-chrome.ts'
import type { MenuRow } from './connection-menu.ts'

/** The shell-owned document the menu renders. */
export const MENU_PAGE = 'dsh-app://shell/connections-menu.html'

/** Width of the menu panel. Narrow enough to leave the page visible around it. */
export const MENU_WIDTH = 320

/** Channel the menu's document listens on for rows. */
export const MENU_ROWS_CHANNEL = 'dsh-desktop:menu-rows'

/** The menu surface. */
export interface MenuView {
  readonly view: WebContentsView
  /** Place the panel beside the rail; its width clamps to a narrow window. */
  layout(content: ContentSize, titlebarHeight?: number): void
  /** Attach it to a window, starting hidden. */
  attach(window: BrowserWindow): void
  /** Show the panel. */
  open(): void
  /** Hide the panel. */
  close(): void
  /** Publish the rows to draw. */
  render(rows: readonly MenuRow[]): void
}

/**
 * Create the menu surface.
 *
 * @param preload - the preload exposing the menu's IPC surface.
 * @returns the view plus its layout and visibility helpers.
 */
export function createMenuView(preload: string): MenuView {
  const view = new WebContentsView({
    webPreferences: {
      preload,
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  })

  view.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  void view.webContents.loadURL(MENU_PAGE)
  // A menu is never the first thing a user should see.
  view.setVisible(false)

  const layout = (content: ContentSize, titlebarHeight = 0): void => {
    const available = Math.max(0, content.width - CONNECTIONS_RAIL_WIDTH)
    view.setBounds({
      x: CONNECTIONS_RAIL_WIDTH,
      y: titlebarHeight,
      width: Math.min(MENU_WIDTH, available),
      height: Math.max(0, content.height - titlebarHeight),
    })
  }

  const relayout = (window: BrowserWindow, titlebarHeight = 0): void => {
    const [width, height] = window.getContentSize()
    layout({ width: width ?? 0, height: height ?? 0 }, titlebarHeight)
  }

  return {
    view,
    layout,
    open(): void { view.setVisible(true) },
    close(): void { view.setVisible(false) },
    render(rows: readonly MenuRow[]): void {
      view.webContents.send(MENU_ROWS_CHANNEL, rows)
    },
    attach(window: BrowserWindow): void {
      window.contentView.addChildView(view)
      relayout(window)
      const lay = (): void => { relayout(window) }
      window.on('resize', lay)
      window.on('maximize', lay)
      window.on('unmaximize', lay)
      window.on('enter-full-screen', lay)
      window.on('leave-full-screen', lay)
    },
  }
}
