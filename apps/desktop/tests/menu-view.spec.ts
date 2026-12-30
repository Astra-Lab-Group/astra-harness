import { expect, it, vi } from 'vitest'

/**
 * The menu view: a native surface over the host page, opened by the rail.
 *
 * It is a third `WebContentsView` for the same reason the rail is one: the menu
 * must not live inside the host document, and it cannot live in a 48px rail. The
 * page behind it is hidden while the menu is up, so there is no z-index contest
 * to lose.
 *
 * See `docs/design/desktop-chrome.md` §4.
 */

const state = vi.hoisted(() => ({ views: [] as unknown[] }))

vi.mock('electron', () => ({
  WebContentsView: class {
    webContents = {
      id: 9,
      loadURL: vi.fn(async () => {}),
      setWindowOpenHandler: vi.fn(),
      on: vi.fn(),
      isDestroyed: () => false,
      send: vi.fn(),
    }
    setBounds = vi.fn()
    setVisible = vi.fn()
    constructor() { state.views.push(this) }
  },
}))

const { createMenuView, MENU_PAGE, MENU_WIDTH } = await import('../src/menu-view.ts')
const { CONNECTIONS_RAIL_WIDTH } = await import('../src/window-chrome.ts')

/** Bounds the view was last laid out with, read through the recorded calls. */
function callsOf(menu: { view: { setBounds: unknown } }): { x: number; width: number }[] {
  const spy = menu.view.setBounds as unknown as { mock: { calls: [{ x: number; width: number }][] } }
  return spy.mock.calls.map(([bounds]) => bounds)
}

it('loads a shell-owned document, never a host URL', () => {
  const menu = createMenuView('preload-menu-surface.cjs')
  expect(MENU_PAGE).toBe('dsh-app://shell/connections-menu.html')
  expect(menu.view.webContents.loadURL).toHaveBeenCalledWith(MENU_PAGE)
})

it('starts hidden and opens on request', () => {
  const menu = createMenuView('preload-menu-surface.cjs')
  expect(menu.view.setVisible).toHaveBeenLastCalledWith(false)
  menu.open()
  expect(menu.view.setVisible).toHaveBeenLastCalledWith(true)
  menu.close()
  expect(menu.view.setVisible).toHaveBeenLastCalledWith(false)
})

it('sits immediately beside the rail, not over it', () => {
  const menu = createMenuView('preload-menu-surface.cjs')
  menu.layout({ width: 1280, height: 820 })
  expect(menu.view.setBounds).toHaveBeenCalledWith({
    x: CONNECTIONS_RAIL_WIDTH,
    y: 0,
    width: MENU_WIDTH,
    height: 820,
  })
})

it('never covers the rail, so the button stays reachable while open', () => {
  const menu = createMenuView('preload-menu-surface.cjs')
  menu.layout({ width: 1280, height: 820 })
  const bounds = callsOf(menu).at(-1)
  expect(bounds?.x).toBeGreaterThanOrEqual(CONNECTIONS_RAIL_WIDTH)
})

it('clamps its width to a narrow window instead of overflowing', () => {
  const menu = createMenuView('preload-menu-surface.cjs')
  menu.layout({ width: CONNECTIONS_RAIL_WIDTH + 120, height: 600 })
  const bounds = callsOf(menu).at(-1)
  expect(bounds?.width).toBeLessThanOrEqual(120)
})

it('publishes rows to its own document', () => {
  const menu = createMenuView('preload-menu-surface.cjs')
  const rows = [{ id: 'a', label: 'Alpha', state: 'ready' as const, visible: true as const,
    primary: 'open-in-new-window' as const, secondary: 'switch-in-window' as const }]
  menu.render(rows)
  expect(menu.view.webContents.send).toHaveBeenCalledWith('dsh-desktop:menu-rows', rows)
})
