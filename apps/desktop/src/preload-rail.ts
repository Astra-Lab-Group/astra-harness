/**
 * The rail's preload: the only channel between the rail document and the shell.
 *
 * The rail is shell chrome on its own origin, so it gets a narrow surface - open
 * or close the connection menu, receive its state, and follow whether it accepts
 * input. Nothing here can reach the host page, and nothing here can read
 * connection credentials: choosing a backend is a command, and resolution stays in
 * the main process.
 *
 * @module preload-rail
 */
import { contextBridge, ipcRenderer } from 'electron'
import { RAIL_IPC } from './rail-ipc.ts'

contextBridge.exposeInMainWorld('dshRail', {
  /** Ask the shell to open or close the connection menu. */
  setMenuOpen: (open: boolean): Promise<void> =>
    ipcRenderer.invoke(RAIL_IPC.menuSet, open) as Promise<void>,
  /** Follow menu state changes the rail did not initiate (scrim click, Escape). */
  onMenuState: (listener: (open: boolean) => void): void => {
    ipcRenderer.on(RAIL_IPC.menuState, (_event, open: unknown) => { listener(open === true) })
  },
  /**
   * Follow whether the rail accepts input.
   *
   * An overlay covers the window while this is false: the rail dims with the page
   * and stops responding, but stays visible, because a hole where a column of
   * chrome used to be would read as a rendering fault.
   */
  onEnabled: (listener: (enabled: boolean) => void): void => {
    ipcRenderer.on(RAIL_IPC.enabled, (_event, enabled: unknown) => { listener(enabled === true) })
  },
})
