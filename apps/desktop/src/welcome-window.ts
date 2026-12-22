/**
 * The native welcome window: a connection list at launch.
 *
 * `docs/design/desktop-chrome.md` §7.1 gives it no special standing - it is
 * created by the same path as any other window, and the only thing that makes it
 * the welcome window is that its connection came from the command line rather
 * than a chosen row.
 *
 * `docs/design/desktop-connections.md` §5.9 says when it appears: no entries, no
 * entry marked default, or a default that cannot be reached. This module owns the
 * window and its channels; the decision belongs to the caller.
 */
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { app, BrowserWindow, ipcMain, WebContentsView, type BrowserWindowConstructorOptions, type IpcMainInvokeEvent } from 'electron'
import type { DesktopLocale } from './locale.ts'
import { WELCOME_IPC, type WelcomeState } from './welcome-api.ts'
import { createScrimView, type ScrimView } from './scrim-view.ts'
import { createManagerView, type ManagerView } from './manager-view.ts'
import { createOverlayStack, type OverlayStack } from './overlay-stack.ts'

/** How the welcome page reaches its entries and leaves itself. */
export interface WelcomeOperations {
  /** @returns the entries to draw, with reachability already resolved. */
  list(): Promise<WelcomeState>
  /** @param id - the entry chosen. @param action - where it opens. */
  choose(id: string, action: 'open-in-new-window' | 'switch-in-window'): Promise<void>
  /** Open the entry editor. */
  add(): Promise<void>
  /** Leave the page for the manager. */
  openManager(): Promise<void>
  /** Start the local backend without creating an entry. */
  useLocal(): Promise<void>
}

/**
 * Resolve the fixed-size welcome window's native material and controls.
 * @param platform - operating system hosting Electron.
 * @param locale - shell-owned localized copy.
 * @returns sandboxed window options with a locale-only preload.
 */
export function welcomeWindowOptions(platform: NodeJS.Platform, locale: DesktopLocale): BrowserWindowConstructorOptions {
  return {
    width: 600,
    height: 700,
    useContentSize: true,
    center: true,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    show: false,
    title: locale.messages.welcomeTitle,
    backgroundColor: platform === 'darwin' || platform === 'win32' ? '#00000000' : '#FFFFFF',
    ...(platform === 'darwin' ? {
      titleBarStyle: 'hidden',
      trafficLightPosition: { x: 21, y: 21 },
      vibrancy: 'menu',
      visualEffectState: 'active',
    } as const : {}),
    ...(platform === 'win32' ? {
      titleBarStyle: 'hidden',
      titleBarOverlay: { color: '#00000000', symbolColor: '#0F1115', height: 42 },
      backgroundMaterial: 'acrylic',
    } as const : {}),
    webPreferences: {
      preload: fileURLToPath(new URL('./preload-welcome.cjs', import.meta.url)),
      additionalArguments: [`--dsh-welcome-locale=${locale.id}`],
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
    },
  }
}

let disposeActiveHandlers: (() => void) | undefined

/**
 * Open the process's sole welcome window.
 * Replaces IPC ownership immediately; the caller closes the previous native window.
 * @param locale - shell-owned localized copy.
 * @param operations - connection reads and the actions the page offers.
 * @returns the visible window and the surfaces beside its page; a failed load destroys it before rejecting.
 */
/** What the caller needs to drive the welcome window's overlay. */
export interface WelcomeWindow {
  readonly window: BrowserWindow
  readonly overlay: OverlayStack
  readonly page: Electron.WebContents
  readonly scrim: ScrimView
  readonly manager: ManagerView
}

export async function openWelcomeWindow(locale: DesktopLocale, operations: WelcomeOperations): Promise<WelcomeWindow> {
  const options = welcomeWindowOptions(process.platform, locale)
  const window = new BrowserWindow(options)
  disposeActiveHandlers?.()
  let active = true
  const disposeHandlers = (): void => {
    if (!active) return
    active = false
    for (const channel of Object.values(WELCOME_IPC)) {
      if (channel === WELCOME_IPC.state) continue
      ipcMain.removeHandler(channel)
    }
    disposeActiveHandlers = undefined
  }
  disposeActiveHandlers = disposeHandlers
  const assertSender = (event: IpcMainInvokeEvent): void => {
    if (!active || event.sender !== page.webContents || event.senderFrame !== page.webContents.mainFrame) {
      throw new Error('desktop welcome: rejected action from an unowned frame')
    }
  }
  ipcMain.handle(WELCOME_IPC.list, async (event) => { assertSender(event); return operations.list() })
  ipcMain.handle(WELCOME_IPC.choose, async (event, id: unknown, action: unknown) => {
    assertSender(event)
    if (typeof id !== 'string' || id === '') throw new Error('desktop welcome: invalid connection id')
    if (action !== 'open-in-new-window' && action !== 'switch-in-window') {
      throw new Error('desktop welcome: invalid action')
    }
    await operations.choose(id, action)
  })
  ipcMain.handle(WELCOME_IPC.add, async (event) => { assertSender(event); await operations.add() })
  ipcMain.handle(WELCOME_IPC.openManager, async (event) => { assertSender(event); await operations.openManager() })
  ipcMain.handle(WELCOME_IPC.useLocal, async (event) => { assertSender(event); await operations.useLocal() })

  window.once('closed', disposeHandlers)

  const page = new WebContentsView({
    webPreferences: {
      preload: fileURLToPath(new URL('./preload-welcome.cjs', import.meta.url)),
      additionalArguments: [`--dsh-welcome-locale=${locale.id}`],
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  })
  page.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  page.webContents.on('will-navigate', (event) => { event.preventDefault() })
  const layPage = (): void => {
    const [width, height] = window.getContentSize()
    page.setBounds({ x: 0, y: 0, width: width ?? 0, height: height ?? 0 })
  }

  const scrim: ScrimView = createScrimView(join(app.getAppPath(), 'lib', 'preload-scrim.cjs'))
  const manager: ManagerView = createManagerView(join(app.getAppPath(), 'lib', 'preload-manager.cjs'))
  const overlay = createOverlayStack({ host: undefined, rail: undefined, scrim, manager })

  window.contentView.addChildView(page)
  scrim.attach(window)
  manager.attach(window)
  layPage()
  window.on('resize', layPage)
  scrim.onDismiss(() => { overlay?.close() })

  try {
    await page.webContents.loadFile(join(app.getAppPath(), 'renderer', 'welcome.html'))
  } catch (error) {
    disposeHandlers()
    if (!window.isDestroyed()) window.destroy()
    throw error
  }
  if (active && !window.isDestroyed()) window.show()
  return { window, overlay, page: page.webContents, scrim, manager }
}
