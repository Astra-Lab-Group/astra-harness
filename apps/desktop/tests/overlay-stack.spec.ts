import { expect, it, vi } from 'vitest'

/**
 * How the shell stacks what it owns.
 *
 * `docs/design/desktop-connections.md` §5.10-§5.11 fix the order and the
 * consequence: the manager sits above a scrim, the scrim above the page and the
 * rail, and while it is open nothing under it can be used while everything under
 * it stays visible.
 *
 * The existing connection menu does the opposite by design - it replaces the page
 * rather than covering it - so the two must not share a toggle. This module is the
 * one place that knows the difference.
 */

const calls: string[] = []

const surfaces = () => ({
  host: { setInert: vi.fn((inert: boolean) => { calls.push(`host:inert:${String(inert)}`) }) },
  rail: { setEnabled: vi.fn((value: boolean) => { calls.push(`rail:enabled:${String(value)}`) }) },
  scrim: {
    open: vi.fn(() => { calls.push('scrim:open') }),
    close: vi.fn(() => { calls.push('scrim:close') }),
  },
  manager: {
    open: vi.fn(() => { calls.push('manager:open') }),
    close: vi.fn(() => { calls.push('manager:close') }),
  },
})

const { createOverlayStack } = await import('../src/overlay-stack.ts')

/** A stack over stand-in surfaces, with the recorded order cleared. */
function fresh() {
  calls.length = 0
  return createOverlayStack(surfaces())
}

it('opens the scrim before the panel, so the panel is never on an undimmed page', () => {
  fresh().open()
  expect(calls).toEqual(['rail:enabled:false', 'host:inert:true', 'scrim:open', 'manager:open'])
})

it('closes the panel before the scrim, so the page is never briefly undimmed and inert', () => {
  const s = fresh()
  s.open()
  calls.length = 0
  s.close()
  expect(calls).toEqual(['manager:close', 'scrim:close', 'host:inert:false', 'rail:enabled:true'])
})

it('keeps the page rendered underneath rather than hiding it', () => {
  // §5.11: hiding under a translucent mask shows an empty window instead of a
  // dimmed one. The page stays rendered; it stops accepting input.
  const s = fresh()
  s.open()
  expect(calls).toContain('host:inert:true')
  expect(calls.some(call => call.startsWith('host:hide'))).toBe(false)
})

it('disables the rail too, because a rail that responded would contradict the mask', () => {
  fresh().open()
  expect(calls).toContain('rail:enabled:false')
})

it('is idempotent, so a second open does not stack two panels', () => {
  const s = fresh()
  s.open()
  calls.length = 0
  s.open()
  expect(calls).toEqual([])
})

it('reports whether it is open', () => {
  const s = fresh()
  expect(s.isOpen()).toBe(false)
  s.open()
  expect(s.isOpen()).toBe(true)
  s.close()
  expect(s.isOpen()).toBe(false)
})
