/**
 * The mask a panel sits on.
 *
 * `docs/design/desktop-connections.md` §5.10: a translucent dark mask over the
 * whole window, through which the page stays visible, and the dismissal target
 * because clicking outside a panel is the most direct way to say "I am done".
 *
 * It is a `WebContentsView` for the same reason the rail and the menu are: it
 * has to sit above the host page without competing for z-index inside a document
 * the shell does not own. The consequence is that its background must be
 * transparent - an opaque view would replace the page rather than dim it, and
 * §5.11 wants the page visible under the mask.
 *
 * The colour is the renderer's, not this module's: the surface paints its own
 * translucent fill from the theme's mask tokens, so a shell-wide palette change
 * does not need a matching change here.
 *
 * @module scrim-view
 */
import { WebContentsView, type BrowserWindow } from 'electron'
import type { ContentSize } from './window-chrome.ts'

/** The shell-owned document the scrim renders. */
export const SCRIM_PAGE = 'dsh-app://shell/scrim.html'

/** What the mask does and does not do; the renderer reads nothing else. */
export interface ScrimView {
  /** The child view that renders the mask. */
  readonly view: WebContentsView
  /** Lay the mask over the whole window. */
  layout(content: ContentSize, titlebarHeight?: number): void
  /** Attach the mask above the host page and below the panel. */
  attach(window: BrowserWindow): void
  /** Show the mask and start accepting dismissal clicks. */
  open(): void
  /** Hide the mask and stop accepting clicks. */
  close(): void
  /** @param listener - called when a click lands on the mask. */
  onDismiss(listener: () => void): void
  /** Report a click from the renderer as a dismissal. */
  handleDismissClick(): void
}

/**
 * Create the scrim surface.
 *
 * @param preload - the preload exposing the mask's click channel.
 * @returns the view plus its layout, visibility and dismissal helpers.
 */
export function createScrimView(preload: string): ScrimView {
  const view = new WebContentsView({
    webPreferences: {
      preload,
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  })

  view.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  // Transparency is the difference between a mask and a blank window: the renderer
  // paints its own translucent fill over this, and the page shows through both.
  view.setBackgroundColor('#00000000')
  void view.webContents.loadURL(SCRIM_PAGE)
  // A mask is never the first thing a user should see.
  view.setVisible(false)

  let dismiss: (() => void) | undefined

  const layout = (content: ContentSize): void => {
    // The mask covers the whole window, including the rail's column: a strip of
    // undimmed page at the edge would read as a rendering fault rather than as
    // an available target.
    view.setBounds({ x: 0, y: 0, width: Math.max(0, content.width), height: Math.max(0, content.height) })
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
    onDismiss(listener: () => void): void {
      dismiss = listener
    },
    handleDismissClick(): void {
      dismiss?.()
    },
  }
}
