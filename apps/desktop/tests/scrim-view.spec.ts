import { expect, it, vi } from 'vitest'

/**
 * The scrim: the mask a panel sits on.
 *
 * `docs/design/desktop-connections.md` §5.10 fixes three things about it that
 * these tests hold: it covers the whole window, it is translucent rather than
 * opaque so the page reads as dimmed rather than replaced, and it is the
 * dismissal target. §5.11 fixes a fourth: the page under it stays visible. A
 * scrim that hid the page would defeat the reason for a translucent mask.
 *
 * It is a `WebContentsView` for the same reason the rail and the menu are: it
 * must sit above the host page without competing with it for z-index inside a
 * document the shell does not own.
 */

const state = vi.hoisted(() => ({
  views: [] as unknown[],
  backgroundColor: [] as (string | undefined)[],
}))

vi.mock('electron', () => ({
  WebContentsView: class {
    webContents = {
      id: 11,
      loadURL: vi.fn(async () => {}),
      setWindowOpenHandler: vi.fn(),
      on: vi.fn(),
      isDestroyed: () => false,
      send: vi.fn(),
    }
    setBounds = vi.fn()
    setVisible = vi.fn()
    setBackgroundColor = vi.fn((color: string) => { state.backgroundColor.push(color) })
    constructor() { state.views.push(this) }
  },
}))

const { createScrimView, SCRIM_PAGE } = await import('../src/scrim-view.ts')

/** Bounds the view was last laid out with, read through the recorded calls. */
function boundsOf(scrim: { view: { setBounds: unknown } }): { x: number; y: number; width: number; height: number }[] {
  const spy = scrim.view.setBounds as unknown as { mock: { calls: [{ x: number; y: number; width: number; height: number }][] } }
  return spy.mock.calls.map(([bounds]) => bounds)
}

it('loads a shell-owned document, never a host URL', () => {
  const scrim = createScrimView('preload-scrim.cjs')
  expect(SCRIM_PAGE).toBe('dsh-app://shell/scrim.html')
  expect(scrim.view.webContents.loadURL).toHaveBeenCalledWith(SCRIM_PAGE)
})

it('starts hidden, because a mask is never the first thing shown', () => {
  const scrim = createScrimView('preload-scrim.cjs')
  expect(scrim.view.setVisible).toHaveBeenCalledWith(false)
})

it('covers the whole window, not the area beside the rail', () => {
  const scrim = createScrimView('preload-scrim.cjs')
  scrim.layout({ width: 1280, height: 800 })
  expect(boundsOf(scrim)[0]).toEqual({ x: 0, y: 0, width: 1280, height: 800 })
})

it('follows a resize so the mask never leaves a strip of page undimmed', () => {
  const scrim = createScrimView('preload-scrim.cjs')
  scrim.layout({ width: 1280, height: 800 })
  scrim.layout({ width: 900, height: 600 })
  expect(boundsOf(scrim).at(-1)).toEqual({ x: 0, y: 0, width: 900, height: 600 })
})

it('is translucent so the page under it stays visible', () => {
  const scrim = createScrimView('preload-scrim.cjs')
  // An opaque background would replace the page instead of dimming it, which
  // §5.10 rejects: the point of the mask is seeing what you return to.
  expect(scrim.view.setBackgroundColor).toHaveBeenCalledWith('#00000000')
})

it('shows and hides without touching the page it covers', () => {
  const scrim = createScrimView('preload-scrim.cjs')
  scrim.open()
  expect(scrim.view.setVisible).toHaveBeenLastCalledWith(true)
  scrim.close()
  expect(scrim.view.setVisible).toHaveBeenLastCalledWith(false)
})

it('reports a dismissal when its surface is clicked', () => {
  const scrim = createScrimView('preload-scrim.cjs')
  const onDismiss = vi.fn()
  scrim.onDismiss(onDismiss)
  // The renderer forwards its click as a named channel; the view does not parse
  // a coordinate or guess what a click meant.
  scrim.handleDismissClick()
  expect(onDismiss).toHaveBeenCalledOnce()
})
