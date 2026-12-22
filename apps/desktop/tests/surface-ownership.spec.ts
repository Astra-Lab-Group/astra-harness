import { expect, it } from 'vitest'

/**
 * Which surface a request arrived on.
 *
 * `ownedBy` answers "which window does this sender belong to", and it answers by
 * matching the sender against the window's *host* page. That is right for a request that
 * comes from the host page - a directory picker, a context menu, a title bar - and wrong
 * for one that comes from a shell surface, because the rail, the menu and the manager are
 * separate views with their own webContents.
 *
 * The consequence is silent and total. An assertion written as
 * `event.sender !== ownedBy(event, windows)?.manager.view.webContents` can never be
 * satisfied: `ownedBy` returns nothing for a manager sender, so the right-hand side is
 * undefined and the comparison is true for every event. The handler returns early, the
 * panel draws no rows, and nothing is logged - which is exactly how it shipped.
 *
 * @module surface-ownership
 */

const { ownedSurface } = await import('../src/surface-ownership.ts')

/** A stand-in record: the four views a window owns, each with its own webContents id. */
const rec = (id: number) => ({
  window: { isDestroyed: () => false },
  host: { webContents: { id: id * 10 + 1 } },
  rail: { view: { webContents: { id: id * 10 + 2 } } },
  menu: { view: { webContents: { id: id * 10 + 3 } } },
  manager: { view: { webContents: { id: id * 10 + 4 } } },
})

it('finds the window whose rail sent the event', () => {
  const first = rec(1)
  const second = rec(2)
  const record = ownedSurface({ sender: { id: second.rail.view.webContents.id } }, [first, second], 'rail')
  expect(record).toBe(second)
})

it('finds the window whose menu sent the event', () => {
  const record = rec(1)
  expect(ownedSurface({ sender: { id: record.menu.view.webContents.id } }, [record], 'menu')).toBe(record)
})

it('finds the window whose manager sent the event', () => {
  const record = rec(1)
  expect(ownedSurface({ sender: { id: record.manager.view.webContents.id } }, [record], 'manager')).toBe(record)
})

it('does not match a surface from a different window', () => {
  // The whole point of a per-window check: the first window's manager must not be able
  // to speak for the second's.
  const first = rec(1)
  const second = rec(2)
  expect(ownedSurface({ sender: { id: first.manager.view.webContents.id } }, [first, second], 'manager')).toBe(first)
  expect(ownedSurface({ sender: { id: second.manager.view.webContents.id } }, [first, second], 'manager')).toBe(second)
})

it('returns nothing for a sender that is not that surface', () => {
  // A host page asking a question that belongs to the manager, or a forged id. The
  // assertion this feeds must reject both.
  const record = rec(1)
  expect(ownedSurface({ sender: { id: record.host.webContents.id } }, [record], 'manager')).toBeUndefined()
})

it('ignores a destroyed window', () => {
  const gone = { ...rec(1), window: { isDestroyed: () => true } }
  expect(ownedSurface({ sender: { id: gone.manager.view.webContents.id } }, [gone], 'manager')).toBeUndefined()
})
