/**
 * The registry is the only sender-to-window mapping in the shell.
 *
 * A handler that cannot resolve its sender must fail rather than act on
 * whichever window happens to be first, so the negative case is tested with the
 * same weight as the positive ones.
 */
import { describe, expect, it, vi } from 'vitest'
import type { BrowserWindow, WebContents } from 'electron'
import { ShellWindowRegistry, type ShellWindow } from '../src/shell-window.ts'

/** A record with only the members the registry reads. */
function record(id: number, hostContents: object, windowContents: object,
  railContents: object = {}, menuContents: object = {}): ShellWindow {
  const window = { webContents: windowContents } as unknown as BrowserWindow
  return {
    id,
    window,
    host: { webContents: hostContents as unknown as WebContents },
    rail: { view: { webContents: railContents } },
    menu: { view: { webContents: menuContents } },
    dispose: vi.fn(),
  } as unknown as ShellWindow
}

describe('ShellWindowRegistry', () => {
  it('resolves a host page sender to the window that owns it', () => {
    const registry = new ShellWindowRegistry()
    const hostA = {}
    registry.add(record(1, hostA, {}))
    registry.add(record(2, {}, {}))
    expect(registry.forHost(hostA as unknown as WebContents)?.id).toBe(1)
  })

  it('resolves each window separately when several are open', () => {
    const registry = new ShellWindowRegistry()
    const hostA = {}
    const hostB = {}
    registry.add(record(1, hostA, {}))
    registry.add(record(2, hostB, {}))
    expect(registry.forHost(hostA as unknown as WebContents)?.id).toBe(1)
    expect(registry.forHost(hostB as unknown as WebContents)?.id).toBe(2)
  })

  it('returns undefined for a sender no window owns', () => {
    const registry = new ShellWindowRegistry()
    registry.add(record(1, {}, {}))
    expect(registry.forHost({} as unknown as WebContents)).toBeUndefined()
    expect(registry.forHost(undefined)).toBeUndefined()
  })

  it('resolves shell-chrome senders through their own accessor', () => {
    const registry = new ShellWindowRegistry()
    const railContents = {}
    const menuContents = {}
    registry.add(record(7, {}, {}, railContents, menuContents))
    expect(registry.forSurface(railContents as unknown as WebContents)?.id).toBe(7)
    expect(registry.forSurface(menuContents as unknown as WebContents)?.id).toBe(7)
    expect(registry.forSurface({} as unknown as WebContents)).toBeUndefined()
  })

  it('reports its size and forgets a removed window', () => {
    const registry = new ShellWindowRegistry()
    const hostA = {}
    registry.add(record(1, hostA, {}))
    registry.add(record(2, {}, {}))
    expect(registry.size).toBe(2)
    registry.remove(1)
    expect(registry.size).toBe(1)
    expect(registry.forHost(hostA as unknown as WebContents)).toBeUndefined()
  })

  it('keeps creation order, so last() is the newest window', () => {
    const registry = new ShellWindowRegistry()
    registry.add(record(1, {}, {}))
    registry.add(record(2, {}, {}))
    expect(registry.all().map(r => r.id)).toEqual([1, 2])
    expect(registry.last()?.id).toBe(2)
    expect(new ShellWindowRegistry().last()).toBeUndefined()
  })
})
