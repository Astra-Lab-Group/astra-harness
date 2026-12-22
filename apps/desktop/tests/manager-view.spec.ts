import { expect, it, vi } from 'vitest'

/**
 * The connection manager: a panel over the window, on a scrim.
 *
 * `docs/design/desktop-connections.md` §5.10-§5.12 fix what these tests hold: it
 * is a panel inside the window rather than a second window, it is centred in the
 * content area, its width and height are bounded, it never touches the window
 * edge, and below its minimum it takes what the window can give rather than
 * overflowing.
 *
 * The panel is a fourth `WebContentsView`, for the same reason the rail and the
 * menu are: it must sit above the host document without competing with it.
 */

const state = vi.hoisted(() => ({ views: [] as unknown[] }))

vi.mock('electron', () => ({
  WebContentsView: class {
    webContents = {
      id: 12,
      loadURL: vi.fn(async () => {}),
      setWindowOpenHandler: vi.fn(),
      on: vi.fn(),
      isDestroyed: () => false,
      send: vi.fn(),
    }
    setBounds = vi.fn()
    setVisible = vi.fn()
    setBackgroundColor = vi.fn()
    constructor() { state.views.push(this) }
  },
}))

const { createManagerView, MANAGER_PAGE, MANAGER_MAX_WIDTH, MANAGER_MIN_WIDTH, MANAGER_MAX_HEIGHT, MANAGER_MARGIN } =
  await import('../src/manager-view.ts')

/** Bounds the view was last laid out with, read through the recorded calls. */
function boundsOf(manager: { view: { setBounds: unknown } }): { x: number; y: number; width: number; height: number }[] {
  const spy = manager.view.setBounds as unknown as { mock: { calls: [{ x: number; y: number; width: number; height: number }][] } }
  return spy.mock.calls.map(([bounds]) => bounds)
}

it('loads a shell-owned document, never a host URL', () => {
  const manager = createManagerView('preload-manager.cjs')
  expect(MANAGER_PAGE).toBe('dsh-app://shell/connections-manager.html')
  expect(manager.view.webContents.loadURL).toHaveBeenCalledWith(MANAGER_PAGE)
})

it('starts hidden', () => {
  const manager = createManagerView('preload-manager.cjs')
  expect(manager.view.setVisible).toHaveBeenCalledWith(false)
})

it('centres the panel in the content area', () => {
  const manager = createManagerView('preload-manager.cjs')
  manager.layout({ width: 1600, height: 1000 })
  const [bounds] = boundsOf(manager)
  expect(bounds).toBeDefined()
  // Centred: the left gap equals the right gap.
  expect(bounds!.x).toBe(1600 - (bounds!.x + bounds!.width))
  expect(bounds!.y).toBe(1000 - (bounds!.y + bounds!.height))
})

it('bounds the width rather than growing with the window', () => {
  const manager = createManagerView('preload-manager.cjs')
  manager.layout({ width: 4000, height: 1000 })
  expect(boundsOf(manager).at(-1)!.width).toBe(MANAGER_MAX_WIDTH)
})

it('bounds the height so the dimmed page stays visible above and below', () => {
  const manager = createManagerView('preload-manager.cjs')
  manager.layout({ width: 1600, height: 2000 })
  expect(boundsOf(manager).at(-1)!.height).toBe(MANAGER_MAX_HEIGHT)
})

it('never touches the window edge', () => {
  const manager = createManagerView('preload-manager.cjs')
  manager.layout({ width: 1600, height: 1000 })
  const [bounds] = boundsOf(manager)
  expect(bounds!.x).toBeGreaterThanOrEqual(MANAGER_MARGIN)
  expect(bounds!.y).toBeGreaterThanOrEqual(MANAGER_MARGIN)
  expect(1600 - (bounds!.x + bounds!.width)).toBeGreaterThanOrEqual(MANAGER_MARGIN)
  expect(1000 - (bounds!.y + bounds!.height)).toBeGreaterThanOrEqual(MANAGER_MARGIN)
})

it('takes what a small window can give instead of overflowing it', () => {
  const manager = createManagerView('preload-manager.cjs')
  manager.layout({ width: 300, height: 200 })
  const [bounds] = boundsOf(manager)
  expect(bounds!.width).toBeLessThanOrEqual(300)
  expect(bounds!.height).toBeLessThanOrEqual(200)
  expect(bounds!.x).toBeGreaterThanOrEqual(0)
  expect(bounds!.y).toBeGreaterThanOrEqual(0)
})

it('keeps the minimum width when the window can afford it', () => {
  const manager = createManagerView('preload-manager.cjs')
  manager.layout({ width: MANAGER_MIN_WIDTH + MANAGER_MARGIN * 2, height: 800 })
  expect(boundsOf(manager).at(-1)!.width).toBe(MANAGER_MIN_WIDTH)
})

it('opens over the scrim and closes without touching the page', () => {
  const manager = createManagerView('preload-manager.cjs')
  manager.open()
  expect(manager.view.setVisible).toHaveBeenLastCalledWith(true)
  manager.close()
  expect(manager.view.setVisible).toHaveBeenLastCalledWith(false)
})
