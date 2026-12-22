import { expect, it, vi } from 'vitest'

/**
 * The rail: a shell-owned strip that never disappears and never overlaps the
 * host page.
 *
 * See `docs/design/desktop-chrome.md` §3.
 */

const state = vi.hoisted(() => ({ views: [] as unknown[] }))

vi.mock('electron', () => ({
  WebContentsView: class {
    webContents = {
      id: 7,
      loadURL: vi.fn(async () => {}),
      setWindowOpenHandler: vi.fn(),
      on: vi.fn(),
      isDestroyed: () => false,
    }
    setBounds = vi.fn()
    constructor() { state.views.push(this) }
  },
}))

const { createRailView, RAIL_PAGE } = await import('../src/rail-view.ts')
const { CONNECTIONS_RAIL_WIDTH } = await import('../src/window-chrome.ts')

it('loads the shell-owned rail document, never a host URL', () => {
  state.views.length = 0
  const rail = createRailView('preload-rail.cjs')
  // A host URL here would put the shell's own chrome on the host's origin.
  expect(RAIL_PAGE).toBe('dsh-app://shell/rail.html')
  expect(rail.view.webContents.loadURL).toHaveBeenCalledWith(RAIL_PAGE)
})

it('occupies the left column for the full height', () => {
  const rail = createRailView('preload-rail.cjs')
  rail.layout({ width: 1280, height: 820 })
  expect(rail.view.setBounds).toHaveBeenCalledWith({
    x: 0, y: 0, width: CONNECTIONS_RAIL_WIDTH, height: 820,
  })
})

it('starts below a platform titlebar', () => {
  const rail = createRailView('preload-rail.cjs')
  rail.layout({ width: 1280, height: 820 }, 40)
  expect(rail.view.setBounds).toHaveBeenCalledWith({
    x: 0, y: 40, width: CONNECTIONS_RAIL_WIDTH, height: 820 - 40,
  })
})

it('follows the window when it is resized', () => {
  const rail = createRailView('preload-rail.cjs')
  const handlers = new Map<string, () => void>()
  let size: [number, number] = [1280, 820]
  const window = {
    contentView: { addChildView: vi.fn() },
    getContentSize: () => size,
    on: (event: string, handler: () => void) => { handlers.set(event, handler) },
  }
  rail.attach(window as unknown as Parameters<typeof rail.attach>[0])
  size = [1000, 700]
  handlers.get('resize')?.()
  expect(rail.view.setBounds).toHaveBeenLastCalledWith({
    x: 0, y: 0, width: CONNECTIONS_RAIL_WIDTH, height: 700,
  })
})

it('opens external links from the rail out of process', () => {
  const rail = createRailView('preload-rail.cjs')
  // The rail is shell chrome; letting it navigate in place would replace it.
  expect(rail.view.webContents.setWindowOpenHandler).toHaveBeenCalled()
})
