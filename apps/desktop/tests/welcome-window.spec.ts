import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resolveDesktopLocale } from '../src/locale.ts'
import type { WelcomeConnection } from '../src/welcome-api.ts'
import { needsWelcome, WELCOME_IPC } from '../src/welcome-api.ts'
import type { WelcomeOperations } from '../src/welcome-window.ts'

const electron = vi.hoisted(() => ({
  create: vi.fn<(options: unknown) => ReturnType<typeof createWindow>>(),
  root: '/desktop-app',
  handlers: new Map<string, (event: unknown, value?: unknown, attributes?: unknown) => Promise<unknown>>(),
}))
vi.mock('electron', () => ({
  app: { getAppPath: () => electron.root },
  BrowserWindow: vi.fn(function (options: unknown) { return electron.create(options) }),
  ipcMain: {
    handle: (name: string, handler: (event: unknown, value?: unknown, attributes?: unknown) => Promise<unknown>) => {
      if (electron.handlers.has(name)) throw new Error(`duplicate IPC handler: ${name}`)
      electron.handlers.set(name, handler)
    },
    removeHandler: (name: string) => electron.handlers.delete(name),
  },
}))

const { openWelcomeWindow, welcomeWindowOptions } = await import('../src/welcome-window.ts')

function createWindow() {
  return {
    webContents: {
      mainFrame: {},
      setWindowOpenHandler: vi.fn<(handler: () => { action: string }) => void>(),
      on: vi.fn<(name: string, handler: (event: { preventDefault(): void }) => void) => void>(),
    },
    loadFile: vi.fn<(path: string) => Promise<undefined>>().mockResolvedValue(undefined),
    isDestroyed: vi.fn().mockReturnValue(false),
    destroy: vi.fn(),
    show: vi.fn(),
    once: vi.fn<(name: string, callback: () => void) => void>(),
  }
}

beforeEach(() => { electron.create.mockReset(); electron.handlers.clear() })

const operations: WelcomeOperations = {
  list: async () => ({ connections: [] }),
  choose: async () => undefined,
  add: async () => undefined,
  openManager: async () => undefined,
  useLocal: async () => undefined,
}

describe('desktop welcome window', () => {
  it.each(['darwin', 'win32', 'linux'] as const)('keeps the %s preview fixed-size and sandboxed', (platform) => {
    const options = welcomeWindowOptions(platform, resolveDesktopLocale('zh-CN'))
    expect(options).toMatchObject({
      width: 600, height: 700, useContentSize: true, center: true, show: false,
      resizable: false, maximizable: false, fullscreenable: false,
      webPreferences: {
        nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true,
        additionalArguments: ['--dsh-welcome-locale=zh-CN'],
      },
    })
    expect(options.webPreferences?.preload).toMatch(/preload-welcome\.cjs$/u)
    if (platform === 'darwin') {
      expect(options.vibrancy).toBe('menu')
      expect(options.visualEffectState).toBe('active')
      expect(options.trafficLightPosition).toEqual({ x: 21, y: 21 })
    } else if (platform === 'win32') {
      expect(options.backgroundMaterial).toBe('acrylic')
      expect(options.titleBarOverlay).toMatchObject({ height: 42 })
    } else {
      expect(options.backgroundColor).toBe('#FFFFFF')
      expect(options.vibrancy).toBeUndefined()
      expect(options.backgroundMaterial).toBeUndefined()
    }
  })

  it('waits for its local document and blocks renderer navigation', async () => {
    const window = createWindow()
    const loaded = Promise.withResolvers<undefined>()
    window.loadFile.mockReturnValue(loaded.promise)
    electron.create.mockReturnValue(window)
    const opening = openWelcomeWindow(resolveDesktopLocale('en'), operations)
    expect(window.show).not.toHaveBeenCalled()
    expect(window.loadFile).toHaveBeenCalledWith(join(electron.root, 'renderer', 'welcome.html'))
    expect(window.webContents.setWindowOpenHandler.mock.calls[0]![0]()).toEqual({ action: 'deny' })
    const event = { preventDefault: vi.fn() }
    window.webContents.on.mock.calls[0]![1](event)
    expect(event.preventDefault).toHaveBeenCalledOnce()
    loaded.resolve(undefined)
    expect(await opening).toBe(window)
    expect(window.show).toHaveBeenCalledOnce()
  })

  it('destroys a window whose document fails to load', async () => {
    const window = createWindow()
    window.loadFile.mockRejectedValue(new Error('missing welcome document'))
    electron.create.mockReturnValue(window)
    await expect(openWelcomeWindow(resolveDesktopLocale('en'), operations)).rejects.toThrow('missing welcome document')
    expect(window.destroy).toHaveBeenCalledOnce()
    expect(electron.handlers.size).toBe(0)
    expect(window.show).not.toHaveBeenCalled()
  })

  it('does not show a window closed while its document was loading', async () => {
    const window = createWindow()
    window.isDestroyed.mockReturnValue(true)
    electron.create.mockReturnValue(window)
    await openWelcomeWindow(resolveDesktopLocale('en'), operations)
    expect(window.show).not.toHaveBeenCalled()
    expect(window.destroy).not.toHaveBeenCalled()
  })

  it('accepts actions only from its own top frame and removes handlers on close', async () => {
    const window = createWindow()
    electron.create.mockReturnValue(window)
    // `assertSender` is the shared guard: every channel the page can call goes
    // through it, and the frame check is what it exists to make.
    const add = vi.fn(operations.add)
    const useLocal = vi.fn(operations.useLocal)
    const choose = vi.fn(operations.choose)
    await openWelcomeWindow(resolveDesktopLocale('en'), { ...operations, add, useLocal, choose })
    const own = { sender: window.webContents, senderFrame: window.webContents.mainFrame }
    const addHandler = electron.handlers.get(WELCOME_IPC.add)!
    await expect(addHandler({ ...own, senderFrame: {} })).rejects.toThrow('unowned frame')
    expect(add).not.toHaveBeenCalled()
    await addHandler(own)
    expect(add).toHaveBeenCalledOnce()
    const local = electron.handlers.get(WELCOME_IPC.useLocal)!
    await expect(local({ ...own, senderFrame: {} })).rejects.toThrow('unowned frame')
    await local(own)
    expect(useLocal).toHaveBeenCalledOnce()
    // `choose` validates its own arguments before it reaches the operation.
    const chooseHandler = electron.handlers.get(WELCOME_IPC.choose)!
    await expect(chooseHandler(own, '', 'open-in-new-window')).rejects.toThrow('invalid connection id')
    await expect(chooseHandler(own, 'x', 'teleport' as 'open-in-new-window')).rejects.toThrow('invalid action')
    expect(choose).not.toHaveBeenCalled()
    await chooseHandler(own, 'x', 'switch-in-window')
    expect(choose).toHaveBeenCalledExactlyOnceWith('x', 'switch-in-window')
    window.once.mock.calls[0]![1]()
    expect(electron.handlers.size).toBe(0)
    expect(window.destroy).not.toHaveBeenCalled()
  })

  it('does not show a superseded window when its delayed document finishes loading', async () => {
    const previous = createWindow()
    const current = createWindow()
    const loaded = Promise.withResolvers<undefined>()
    previous.loadFile.mockReturnValue(loaded.promise)
    electron.create.mockReturnValueOnce(previous).mockReturnValueOnce(current)
    const opening = openWelcomeWindow(resolveDesktopLocale('en'), operations)
    await openWelcomeWindow(resolveDesktopLocale('en'), operations)
    loaded.resolve(undefined)
    await opening
    expect(previous.show).not.toHaveBeenCalled()
    expect(current.show).toHaveBeenCalledOnce()
    previous.once.mock.calls[0]![1]()
    current.once.mock.calls[0]![1]()
  })

  it('replaces handlers before the previous native window emits closed', async () => {
    const previous = createWindow()
    const current = createWindow()
    electron.create.mockReturnValueOnce(previous).mockReturnValueOnce(current)
    const previousList = vi.fn(operations.list)
    const currentList = vi.fn(operations.list)
    await openWelcomeWindow(resolveDesktopLocale('en'), { ...operations, list: previousList })
    const previousHandler = electron.handlers.get(WELCOME_IPC.list)!
    const previousSender = { sender: previous.webContents, senderFrame: previous.webContents.mainFrame }
    await openWelcomeWindow(resolveDesktopLocale('en'), { ...operations, list: currentList })
    const currentHandler = electron.handlers.get(WELCOME_IPC.list)!
    await expect(previousHandler(previousSender)).rejects.toThrow('unowned frame')
    await expect(currentHandler(previousSender)).rejects.toThrow('unowned frame')
    previous.once.mock.calls[0]![1]()
    expect(electron.handlers.get(WELCOME_IPC.list)).toBe(currentHandler)
    await currentHandler({ sender: current.webContents, senderFrame: current.webContents.mainFrame })
    expect(currentList).toHaveBeenCalledOnce()
    expect(previousList).not.toHaveBeenCalled()
    current.once.mock.calls[0]![1]()
    expect(electron.handlers.size).toBe(0)
  })

  it('asks only when the shell cannot proceed on its own', () => {
    // §5.9: exactly three cases - no entries, no default, or a default that
    // cannot be reached. A page shown for any other reason is asking a question
    // the shell already answered.
    const entry = (id: string, extra: Partial<WelcomeConnection> = {}): WelcomeConnection => ({
      id, label: id, url: 'http://127.0.0.1:3080', ...extra,
    })
    expect(needsWelcome({ connections: [] })).toBe(true)
    expect(needsWelcome({ connections: [entry('one')] })).toBe(true)
    expect(needsWelcome({ connections: [entry('one', { default: true })] })).toBe(false)
    expect(needsWelcome({ connections: [entry('one', { default: true, reachable: false })] })).toBe(true)
    expect(needsWelcome({ connections: [entry('one', { default: true, reachable: false }), entry('two', { reachable: true })] })).toBe(true)
    expect(needsWelcome({ connections: [entry('one', { reachable: false }), entry('two', { default: true, reachable: true })] })).toBe(false)
  })
})
