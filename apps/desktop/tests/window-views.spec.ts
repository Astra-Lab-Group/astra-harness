import { expect, it } from 'vitest'

/**
 * Resolving an event to the window that owns it.
 *
 * `viewsOf` matched the sender against the host page only, and it is called for every
 * IPC event - including ones from the rail, the menu and the manager. For those it found
 * nothing, so the reply went to `undefined` and `target?.send` skipped. The application
 * logged it exactly: `rows=2 from=6 to=none`, two rows delivered to nothing.
 *
 * The caller's question is "which window owns this sender", and any of the window's four
 * views answers it. The page is one of those four, so host-page events resolve exactly as
 * before; surface events start resolving too.
 *
 * The fixtures use the shapes the application actually stores - the host page exposes
 * `webContents` directly, the shell surfaces wrap it in `view` - because a fixture that
 * flattens them cannot tell "matched the page" from "matched the rail", which is the
 * confusion this exists to prevent.
 *
 * @module window-views
 */

const { viewsOf } = await import('../src/window-views.ts')

/** A stand-in record in the shapes the application stores. */
const rec = (windowId: number, pageId: number, railId: number, managerId: number) => ({
  id: windowId,
  window: { isDestroyed: () => false },
  host: { webContents: { id: pageId } },
  rail: { view: { webContents: { id: railId } } },
  menu: { view: { webContents: { id: railId + 1 } } },
  scrim: { view: { webContents: { id: railId + 2 } } },
  manager: { view: { webContents: { id: managerId } } },
  overlay: { name: 'overlay' },
})

it('finds the window whose host page sent the event', () => {
  const first = rec(1, 41, 51, 61)
  const second = rec(2, 42, 52, 62)
  const views = viewsOf({ sender: { id: 42 } }, [first, second])
  expect(views?.rail).toBe(second.rail)
  expect(views?.host).toBe(second.host)
})

it('finds the window whose manager sent the event', () => {
  // The regression. A surface event identifies its window just as a page event does, and
  // treating only the page as an owner sent the panel's state to nothing.
  const first = rec(1, 41, 51, 61)
  const second = rec(2, 42, 52, 62)
  const views = viewsOf({ sender: { id: 62 } }, [first, second])
  expect(views?.manager).toBe(second.manager)
})

it('finds the window whose rail sent the event', () => {
  const record = rec(1, 41, 51, 61)
  expect(viewsOf({ sender: { id: 51 } }, [record])?.rail).toBe(record.rail)
})

it('returns nothing for a sender no window owns', () => {
  // A guest page or a forged id. Returning the newest window's views here would let an
  // unowned page act on a window, which is the whole point of the check.
  expect(viewsOf({ sender: { id: 99 } }, [rec(1, 41, 51, 61), rec(2, 42, 52, 62)])).toBeUndefined()
})

it('does not match on the window id', () => {
  // The window's id and a view's webContents id are unrelated numbers in the same
  // integer space. Treating them as one sent replies to the wrong place.
  const record = rec(7, 41, 51, 61)
  expect(viewsOf({ sender: { id: 7 } }, [record])).toBeUndefined()
})

it('ignores a window that is already destroyed', () => {
  const gone = { ...rec(1, 41, 51, 61), window: { isDestroyed: () => true } }
  expect(viewsOf({ sender: { id: 41 } }, [gone])).toBeUndefined()
})

it('falls back to the newest window when there is no sender', () => {
  const first = rec(1, 41, 51, 61)
  const second = rec(2, 42, 52, 62)
  expect(viewsOf(undefined, [first, second])?.rail).toBe(second.rail)
})

it('returns nothing rather than a wrong window when no window is alive', () => {
  expect(viewsOf(undefined, [])).toBeUndefined()
})
