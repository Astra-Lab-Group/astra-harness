/**
 * The welcome page's only contact with the main process.
 *
 * The page draws a connection list and reports a choice
 * (`docs/design/desktop-connections.md` §5.7). It receives no credential and
 * offers no sign-in: those belong to the Host, which a user reaches after
 * connecting.
 */
import { contextBridge, ipcRenderer } from 'electron'
import { resolveDesktopLocale } from './locale.ts'
import { WELCOME_IPC, type WelcomeApi, type WelcomeState } from './welcome-api.ts'

const prefix = '--dsh-welcome-locale='
const locale = process.argv.find(argument => argument.startsWith(prefix))?.slice(prefix.length)
if (locale === undefined) throw new Error('desktop welcome: missing window locale')

const localeCopy = resolveDesktopLocale(locale)
const api: WelcomeApi = {
  id: localeCopy.id,
  messages: localeCopy.messages as unknown as Readonly<Record<string, string>>,
  listConnections: () => ipcRenderer.invoke(WELCOME_IPC.list) as Promise<WelcomeState>,
  choose: (id: string, action: 'open-in-new-window' | 'switch-in-window') =>
    ipcRenderer.invoke(WELCOME_IPC.choose, id, action) as Promise<void>,
  add: () => ipcRenderer.invoke(WELCOME_IPC.add) as Promise<void>,
  openManager: () => ipcRenderer.invoke(WELCOME_IPC.openManager) as Promise<void>,
  useLocal: () => ipcRenderer.invoke(WELCOME_IPC.useLocal) as Promise<void>,
  onState: (listener: (state: WelcomeState) => void) => {
    const receive = (_event: Electron.IpcRendererEvent, state: WelcomeState): void => { listener(state) }
    ipcRenderer.on(WELCOME_IPC.state, receive)
    return () => { ipcRenderer.removeListener(WELCOME_IPC.state, receive) }
  },
}
contextBridge.exposeInMainWorld('dshWelcome', api)
