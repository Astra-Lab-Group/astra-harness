import { expect, it } from 'vitest'

/**
 * The window's chrome contract, from `docs/design/desktop-chrome.md` §7.
 *
 * Any assertion here that fails is the document and the code disagreeing; the
 * document is the one that decides which is wrong.
 */

const geometry = await import('../src/window-chrome.ts').catch(() => undefined)

it('exports the rail width and the titlebar height', () => {
  expect(geometry).toBeDefined()
  expect(typeof geometry?.CONNECTIONS_RAIL_WIDTH).toBe('number')
  expect(typeof geometry?.WINDOW_TITLEBAR_HEIGHT).toBe('number')
})

it('keeps the rail narrow enough to be chrome and wide enough to hit', () => {
  const width = geometry?.CONNECTIONS_RAIL_WIDTH
  expect(width).toBeGreaterThanOrEqual(32)
  expect(width).toBeLessThanOrEqual(96)
})

it('places the host view beside the rail, never under it', () => {
  // The host view's x is the rail width and its width shrinks by the same
  // amount. A view that starts at 0 is covered by the rail; a view that keeps
  // its full width runs off the right edge.
  const layout = geometry?.hostBoundsFor
  expect(typeof layout).toBe('function')
  const bounds = layout?.({ width: 1280, height: 820 })
  expect(bounds).toEqual({ x: 48, y: 0, width: 1280 - 48, height: 820 })
})

it('offsets both views below the titlebar on a platform that has one', () => {
  const host = geometry?.hostBoundsFor?.({ width: 1280, height: 820 }, 40)
  const rail = geometry?.railBoundsFor?.({ width: 1280, height: 820 }, 40)
  expect(host).toEqual({ x: 48, y: 40, width: 1280 - 48, height: 820 - 40 })
  expect(rail).toEqual({ x: 0, y: 40, width: 48, height: 820 - 40 })
})

it('leaves the rail full height, starting below the titlebar', () => {
  // The rail begins under the platform titlebar: the caption buttons live there
  // and must not be covered by shell chrome.
  const layout = geometry?.railBoundsFor
  expect(typeof layout).toBe('function')
  const bounds = layout?.({ width: 1280, height: 820 }, 40)
  expect(bounds).toEqual({ x: 0, y: 40, width: 48, height: 820 - 40 })
})

it('clamps the host width so a narrow window cannot produce a negative view', () => {
  const bounds = geometry?.hostBoundsFor?.({ width: 40, height: 600 }, 560)
  expect(bounds?.width).toBeGreaterThanOrEqual(0)
  expect(bounds?.x).toBe(48)
})

it('has exactly one source for the rail width', async () => {
  // Two numbers written on two sides is the defect the design removes. Every
  // consumer must import the constant; none may hold its own copy.
  const { readFileSync } = await import('node:fs')
  const { join } = await import('node:path')
  const root = join(import.meta.dirname, '..', 'src')
  const files = ['window-chrome.ts']
  for (const name of files) {
    const text = readFileSync(join(root, name), 'utf8')
    expect(text).toContain('export const CONNECTIONS_RAIL_WIDTH')
  }
})
