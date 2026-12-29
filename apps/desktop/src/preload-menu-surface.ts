/**
 * The menu surface's preload.
 *
 * Four capabilities, and no more: receive the rows to draw, report a choice,
 * report a dismissal, and ask for the manager. It cannot list connections itself
 * and cannot resolve credentials — a choice is a command, and resolution stays in
 * the main process where the credential references live.
 *
 * @module preload-menu-surface
 */
import { contextBridge, ipcRenderer } from 'electron'
import { MENU_IPC } from './menu-ipc.ts'

contextBridge.exposeInMainWorld('dshMenu', {
  /** Rows to draw, pushed whenever the list or its reachability changes. */
  onRows: (listener: (rows: unknown) => void): void => {
    ipcRenderer.on(MENU_IPC.rows, (_event, rows: unknown) => { listener(rows) })
  },
  /** The user picked an entry and an action. */
  choose: (id: string, action: string): Promise<void> =>
    ipcRenderer.invoke(MENU_IPC.choose, id, action) as Promise<void>,
  /** The menu should close (Escape, or a dismissal the document noticed). */
  dismiss: (): Promise<void> =>
    ipcRenderer.invoke(MENU_IPC.dismiss) as Promise<void>,
  /** The user asked for the connection manager. */
  manage: (): Promise<void> =>
    ipcRenderer.invoke(MENU_IPC.manage) as Promise<void>,
})
