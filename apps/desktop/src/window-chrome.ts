/**
 * Shared window geometry: the rail on the left and the host view beside it.
 *
 * The window is two columns. The shell owns the rail; the host page lives in the
 * view to its right. Bounds are computed here once and handed to the main process
 * over IPC, so the rail width must never be written twice — a renderer that
 * subtracts 48 and a main process that assumes 48 are the same number until one
 * of them changes.
 *
 * See `docs/design/desktop-chrome.md` §2 and §6.
 *
 * @module window-chrome
 */

/** Width of the shell's rail, in device-independent pixels. */
export const CONNECTIONS_RAIL_WIDTH = 48

/** Height of the platform titlebar strip the rail starts below. */
export const WINDOW_TITLEBAR_HEIGHT = 40

/** A rectangle in window content coordinates. */
export interface ChromeBounds {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/** The window's content area. */
export interface ContentSize {
  readonly width: number
  readonly height: number
}

/**
 * Bounds for the host page: everything to the right of the rail.
 *
 * The width clamps at zero so a window narrower than the rail cannot produce a
 * negative view size, which Electron rejects.
 *
 * @param content - window content size.
 * @param titlebarHeight - height reserved by the platform titlebar, if any.
 * @returns the host view rectangle.
 */
export function hostBoundsFor(content: ContentSize, titlebarHeight = 0): ChromeBounds {
  const x = CONNECTIONS_RAIL_WIDTH
  const width = Math.max(0, content.width - CONNECTIONS_RAIL_WIDTH)
  return { x, y: titlebarHeight, width, height: Math.max(0, content.height - titlebarHeight) }
}

/**
 * Bounds for the rail: the full height of the content area, at the left edge.
 *
 * @param content - window content size.
 * @param titlebarHeight - height reserved by the platform titlebar, if any.
 * @returns the rail rectangle.
 */
export function railBoundsFor(content: ContentSize, titlebarHeight = 0): ChromeBounds {
  return {
    x: 0,
    y: titlebarHeight,
    width: CONNECTIONS_RAIL_WIDTH,
    height: Math.max(0, content.height - titlebarHeight),
  }
}
