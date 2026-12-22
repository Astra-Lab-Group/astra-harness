/**
 * The connection manager: a panel over the window, on the scrim.
 *
 * `docs/design/desktop-connections.md` §5.10-§5.12. It is a panel rather than a
 * second window because it is defined by the same geometry system as the rest of
 * the shell, it moves with the window, and closing the window closes it.
 *
 * Sizing is bounded at both ends for reasons the document states: wide enough
 * that a row shows its label, address and actions without wrapping, narrow enough
 * that it does not read as another window, and short enough that the dimmed page
 * stays visible above and below. That last one is not decoration - visible page
 * around the panel is what tells a reader they can dismiss it.
 *
 * @module manager-view
 */
import { WebContentsView, type BrowserWindow } from 'electron'
import type { ContentSize } from './window-chrome.ts'

/** The shell-owned document the manager renders. */
export const MANAGER_PAGE = 'dsh-app://shell/connections-manager.html'

/** A row of label, address and actions fits without wrapping. */
export const MANAGER_MAX_WIDTH = 720
/** The width at which the list stops being a list. */
export const MANAGER_MIN_WIDTH = 320
/** Leaves the dimmed page visible above and below. */
export const MANAGER_MAX_HEIGHT = 560
/** The panel never touches the window edge. */
export const MANAGER_MARGIN = 24

/** The panel's visibility and geometry. */
export interface ManagerView {
  /** The child view that renders the panel. */
  readonly view: WebContentsView
  /** Centre the panel in the content area, within its bounds. */
  layout(content: ContentSize, titlebarHeight?: number): void
  /** Attach the panel above the scrim. */
  attach(window: BrowserWindow): void
  /** Show the panel. */
  open(): void
  /** Hide the panel. */
  close(): void
}

/**
 * Clamp a desired dimension into what the window can afford.
 *
 * Below the minimum the panel takes what is available rather than overflowing: a
 * panel wider than the window would be clipped, and a clipped list is worse than
 * a narrow one.
 *
 * @param available - the content dimension.
 * @param min - preferred floor, used only when the window can afford it.
 * @param max - preferred ceiling.
 * @returns the chosen dimension and the offset that centres it.
 */
export function fitDimension(available: number, min: number, max: number): { size: number; offset: number } {
  const usable = Math.max(0, available - MANAGER_MARGIN * 2)
  const size = usable >= min ? Math.min(max, usable) : Math.max(0, usable)
  const offset = Math.max(0, Math.round((available - size) / 2))
  return { size, offset }
}

/**
 * Create the manager surface.
 *
 * @param preload - the preload exposing the manager's IPC surface.
 * @returns the view plus its layout and visibility helpers.
 */
export function createManagerView(preload: string): ManagerView {
  const view = new WebContentsView({
    webPreferences: {
      preload,
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  })

  view.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  void view.webContents.loadURL(MANAGER_PAGE)
  view.setVisible(false)

  const layout = (content: ContentSize): void => {
    const width = fitDimension(content.width, MANAGER_MIN_WIDTH, MANAGER_MAX_WIDTH)
    const height = fitDimension(content.height, MANAGER_MAX_HEIGHT, MANAGER_MAX_HEIGHT)
    view.setBounds({ x: width.offset, y: height.offset, width: width.size, height: height.size })
  }

  const relayout = (window: BrowserWindow): void => {
    const [width, height] = window.getContentSize()
    layout({ width: width ?? 0, height: height ?? 0 })
  }

  return {
    view,
    layout,
    attach(window: BrowserWindow): void {
      window.contentView.addChildView(view)
      relayout(window)
      window.on('resize', () => { relayout(window) })
      window.on('maximize', () => { relayout(window) })
      window.on('unmaximize', () => { relayout(window) })
      window.on('enter-full-screen', () => { relayout(window) })
    },
    open(): void {
      view.setVisible(true)
    },
    close(): void {
      view.setVisible(false)
    },
  }
}
