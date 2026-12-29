import { expect, it } from 'vitest'

/**
 * The connection menu: what it offers, and how it closes.
 *
 * The menu's behaviour is pure — given entries and a chosen action it returns the
 * command to run. Keeping it out of the DOM is what makes the close paths
 * (scrim, Escape, choose) testable without a renderer.
 *
 * See `docs/design/desktop-chrome.md` §4.
 */

const menu = await import('../src/connection-menu.ts')

it('lists every entry, including unreachable ones', () => {
  const entries = [
    { id: 'a', label: 'Alpha', kind: 'attach' as const, url: 'http://127.0.0.1:1' },
    { id: 'b', label: 'Beta', kind: 'attach' as const, url: 'http://127.0.0.1:2' },
  ]
  const rows = menu.menuRows(entries)
  expect(rows.map(row => row.id)).toEqual(['a', 'b'])
  // A hidden unreachable entry reads as "it does not exist".
  expect(rows.every(row => row.visible)).toBe(true)
})

it('marks a row whose dial is known to fail, without hiding it', () => {
  const rows = menu.menuRows(
    [{ id: 'a', label: 'Alpha', kind: 'attach' as const, url: 'http://127.0.0.1:1' }],
    { unreachable: new Map([['a', 'connection refused']]) },
  )
  expect(rows[0]?.state).toBe('unreachable')
  expect(rows[0]?.detail).toContain('connection refused')
  expect(rows[0]?.visible).toBe(true)
})

it('offers both actions, with the lossless one primary', () => {
  const rows = menu.menuRows([
    { id: 'a', label: 'Alpha', kind: 'attach' as const, url: 'http://127.0.0.1:1' },
  ])
  expect(rows[0]?.primary).toBe('open-in-new-window')
  expect(rows[0]?.secondary).toBe('switch-in-window')
})

it('closes on scrim click, on Escape, and after a choice', () => {
  for (const event of ['scrim', 'escape', 'choose'] as const) {
    expect(menu.closesOn(event)).toBe(true)
  }
})

it('carries the switching warning, because the reload loses drafts', () => {
  expect(menu.SWITCH_WARNING).toMatch(/draft|reload|lose/i)
})

it('reports that the host page is inert while the menu is open', () => {
  // Covering without intercepting lets clicks through; intercepting without
  // covering leaves the page unresponsive with no visible reason.
  const state = menu.menuState(true)
  expect(state).toEqual({ open: true, scrimVisible: true, hostInteractive: false })
  expect(menu.menuState(false)).toEqual({ open: false, scrimVisible: false, hostInteractive: true })
})
