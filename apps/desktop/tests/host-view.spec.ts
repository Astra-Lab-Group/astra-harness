import { expect, it, vi } from 'vitest'

/**
 * The host view is the seam the shell's chrome depends on: it holds the host
 * page beside the rail, and everything that used to mean "the window" now means
 * "this view's webContents".
 *
 * See `docs/design/desktop-chrome.md` §1.1 and §7.
 */

const state = vi.hoisted(() => ({ views: [] as unknown[] }))

vi.mock('electron', () => ({
  WebContentsView: class {
    webContents = {
      id: 42,
      loadURL: vi.fn(async () => {}),
      mainFrame: { url: 'dsh-app://app/' },
      setWindowOpenHandler: vi.fn(),
      on: vi.fn(),
      isDestroyed: () => false,
    }
    setBounds = vi.fn()
    setVisible = vi.fn()
    constructor(_options: { webPreferences: Record<string, unknown> }) {
      state.views.push(this)
    }
  },
}))

const { createHostView } = await import('../src/host-view.ts')
const { CONNECTIONS_RAIL_WIDTH } = await import('../src/window-chrome.ts')

it('creates one child view for the host page', () => {
  state.views.length = 0
  createHostView('preload.js')
  expect(state.views).toHaveLength(1)
})

it('exposes the view\'s webContents as the host page', () => {
  const host = createHostView('preload.js')
  expect(host.webContents).toBe(host.view.webContents)
})

it('lays the host view out beside the rail, not under it', () => {
  const host = createHostView('preload.js')
  host.layout({ width: 1280, height: 820 })
  expect(host.view.setBounds).toHaveBeenCalledWith({
    x: CONNECTIONS_RAIL_WIDTH,
    y: 0,
    width: 1280 - CONNECTIONS_RAIL_WIDTH,
    height: 820,
  })
})

it('offsets the host view below a platform titlebar', () => {
  const host = createHostView('preload.js')
  host.layout({ width: 1280, height: 820 }, 40)
  expect(host.view.setBounds).toHaveBeenCalledWith({
    x: CONNECTIONS_RAIL_WIDTH,
    y: 40,
    width: 1280 - CONNECTIONS_RAIL_WIDTH,
    height: 820 - 40,
  })
})

it('attaches the view to a window and lays it out from the window size', () => {
  const host = createHostView('preload.js')
  const addChildView = vi.fn()
  const window = {
    contentView: { addChildView },
    getContentSize: () => [1280, 820],
    on: vi.fn(),
  }
  host.attach(window as unknown as Parameters<typeof host.attach>[0])
  expect(addChildView).toHaveBeenCalledWith(host.view)
  expect(host.view.setBounds).toHaveBeenCalledWith({
    x: CONNECTIONS_RAIL_WIDTH,
    y: 0,
    width: 1280 - CONNECTIONS_RAIL_WIDTH,
    height: 820,
  })
})

it('follows the window when it is resized', () => {
  // A native view is positioned in absolute coordinates and does not follow its
  // window. Without this, resizing leaves the page the wrong size or offset.
  const host = createHostView('preload.js')
  const handlers = new Map<string, () => void>()
  let size: [number, number] = [1280, 820]
  const window = {
    contentView: { addChildView: vi.fn() },
    getContentSize: () => size,
    on: (event: string, handler: () => void) => { handlers.set(event, handler) },
  }
  host.attach(window as unknown as Parameters<typeof host.attach>[0])
  expect(handlers.has('resize')).toBe(true)

  size = [900, 700]
  handlers.get('resize')?.()
  expect(host.view.setBounds).toHaveBeenLastCalledWith({
    x: CONNECTIONS_RAIL_WIDTH,
    y: 0,
    width: 900 - CONNECTIONS_RAIL_WIDTH,
    height: 700,
  })
})

it('hides the page for a surface that replaces it', () => {
  // The connection menu. A page still painting underneath would be waste, and nothing
  // is meant to be visible where the menu is.
  const host = createHostView('preload.js')
  host.hide()
  expect(host.view.setVisible).toHaveBeenCalledWith(false)
  host.show()
  expect(host.view.setVisible).toHaveBeenLastCalledWith(true)
})

it('keeps the page visible but inert for a surface that covers it', () => {
  // The manager, under a translucent scrim. Hiding it would show an empty window where
  // a dimmed one was intended - the opposite of what a mask is for. `WebContentsView`
  // has no pointer-input switch, so the page is told and its document refuses input.
  const host = createHostView('preload.js')
  const send = vi.fn()
  host.view.webContents.send = send
  host.setInert(true)
  expect(host.view.setVisible).not.toHaveBeenCalled()
  expect(send).toHaveBeenCalledWith('dsh-host:inert', true)
  host.setInert(false)
  expect(send).toHaveBeenLastCalledWith('dsh-host:inert', false)
})
