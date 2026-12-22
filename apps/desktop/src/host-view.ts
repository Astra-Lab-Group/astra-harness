/**
 * Where the host page lives.
 *
 * The window used to *be* the host page: `navigateMain` loaded into the window
 * itself, and every IPC validated its sender against `mainWindow.webContents`.
 * Shell chrome needs its own native view, so the host page moves into a child
 * `WebContentsView` and the window carries the shell.
 *
 * Everything that means "the host page" goes through this one accessor. That is
 * what makes the migration reviewable: a reader can grep for `hostWebContents`
 * and see every place that assumed the two were the same object.
 *
 * See `docs/design/desktop-chrome.md` §1.1.
 *
 * @module host-view
 */
import { WebContentsView, type BrowserWindow, type WebContents } from 'electron'
import { hostBoundsFor, railBoundsFor, type ContentSize } from './window-chrome.ts'

/** Main → host page: whether it accepts pointer input. */
const HOST_IPC = {
  inert: 'dsh-host:inert',
} as const

/** The host page's view, created once per window and kept beside the rail. */
export interface HostView {
  /** The child view that renders the host page. */
  readonly view: WebContentsView
  /** The host page's webContents — the accessor the rest of the shell uses. */
  readonly webContents: WebContents
  /** Re-lay the host view and the rail for a new window size. */
  layout(content: ContentSize, titlebarHeight?: number): void
  /** Attach the views to a window. */
  attach(window: BrowserWindow): void
  /**
   * Remove the page from the window.
   *
   * For a surface that *replaces* the page - the connection menu. A page still
   * painting underneath would be waste, and nothing is meant to be visible there.
   */
  hide(): void
  /** Put the page back after {@link hide}. */
  show(): void
  /**
   * Stop the page accepting input while it stays visible.
   *
   * For a surface that *covers* the page - the manager, under a translucent scrim.
   * Hiding it would show an empty window rather than a dimmed one, which is the
   * opposite of what a mask is for. `WebContentsView` has no pointer-input switch,
   * so the page is told and its document sets `pointer-events: none`.
   */
  setInert(inert: boolean): void
}

/**
 * Create the host view for a window.
 *
 * @param preload - the product preload the host page runs under.
 * @returns the view and a layout function that keeps it beside the rail.
 */
export function createHostView(preload: string): HostView {
  const view = new WebContentsView({
    webPreferences: {
      preload,
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  })

  const layout = (content: ContentSize, titlebarHeight = 0): void => {
    view.setBounds(hostBoundsFor(content, titlebarHeight))
  }

  return {
    view,
    webContents: view.webContents,
    layout,
    hide(): void {
      view.setVisible(false)
    },
    show(): void {
      view.setVisible(true)
    },
    setInert(inert: boolean): void {
      // The view keeps rendering; the document stops taking pointer events. A
      // message rather than a flag, because the page is the only thing that can
      // refuse input through a view.
      view.webContents.send(HOST_IPC.inert, inert)
    },
    attach(window: BrowserWindow): void {
      window.contentView.addChildView(view)
      const lay = (): void => {
        const [width, height] = window.getContentSize()
        layout({ width: width ?? 0, height: height ?? 0 })
      }
      lay()
      // A native view does not follow its window: it is positioned in absolute
      // content coordinates, so a resize that is not observed leaves the page the
      // wrong size or offset from the rail.
      window.on('resize', lay)
      window.on('maximize', lay)
      window.on('unmaximize', lay)
      window.on('enter-full-screen', lay)
      window.on('leave-full-screen', lay)
    },
  }
}

/** Bounds for the rail, re-exported so callers do not import two modules. */
export { railBoundsFor }
