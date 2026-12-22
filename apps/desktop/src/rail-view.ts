/**
 * The rail: the shell's own column, beside the host page.
 *
 * It is a separate `WebContentsView` rather than markup injected into the host
 * page. The host owns that document, replaces it on navigation, and the shell
 * cannot defend anything inside it — so shell chrome gets its own view, and the
 * isolation is structural rather than a z-index argument.
 *
 * See `docs/design/desktop-chrome.md` §1 and §3.
 *
 * @module rail-view
 */
import { WebContentsView, type BrowserWindow } from 'electron'
import { railBoundsFor, type ContentSize } from './window-chrome.ts'
import { RAIL_IPC } from './rail-ipc.ts'

/** The shell-owned document the rail renders. Served from `renderer/` under the app scheme. */
export const RAIL_PAGE = 'dsh-app://shell/rail.html'

/** The rail's view and the rectangle it occupies. */
export interface RailView {
  /** The child view that renders the rail. */
  readonly view: WebContentsView
  /** Re-lay the rail for a new window size. */
  layout(content: ContentSize, titlebarHeight?: number): void
  /** Attach the rail to a window and keep it sized with that window. */
  attach(window: BrowserWindow): void
  /**
   * Whether the rail accepts input.
   *
   * It dims with the page while an overlay covers the window. A rail that still
   * responded would contradict the mask sitting on top of it.
   */
  setEnabled(enabled: boolean): void
}

/**
 * Create the rail view.
 *
 * @param preload - the preload script exposing the rail's IPC surface.
 * @returns the view plus its layout and attach helpers.
 */
export function createRailView(preload: string): RailView {
  const view = new WebContentsView({
    webPreferences: {
      preload,
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  })

  // The rail is chrome. Letting it navigate would replace the shell's own UI
  // with whatever it navigated to; external links leave the app instead.
  view.webContents.setWindowOpenHandler(({ url }) => {
    void import('electron').then(({ shell }) => shell.openExternal(url))
    return { action: 'deny' }
  })

  void view.webContents.loadURL(RAIL_PAGE)

  const layout = (content: ContentSize, titlebarHeight = 0): void => {
    view.setBounds(railBoundsFor(content, titlebarHeight))
  }

  return {
    view,
    layout,
    attach(window: BrowserWindow): void {
      window.contentView.addChildView(view)
      const lay = (): void => {
        const [width, height] = window.getContentSize()
        layout({ width: width ?? 0, height: height ?? 0 })
      }
      lay()
      window.on('resize', lay)
      window.on('maximize', lay)
      window.on('unmaximize', lay)
      window.on('enter-full-screen', lay)
      window.on('leave-full-screen', lay)
    },
    setEnabled(enabled: boolean): void {
      // `WebContentsView` has no pointer-input switch, so the state is rendered by
      // the document itself: pointer-events off, and a dim that matches the mask
      // the rest of the window is under. It stays visible, because a hole where a
      // column of chrome used to be reads as a rendering fault.
      view.webContents.send(RAIL_IPC.enabled, enabled)
    },
  }
}
