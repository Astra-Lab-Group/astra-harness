/**
 * The mask's only job: tell the main process that it was clicked.
 *
 * The renderer does not decide what a dismissal closes. It cannot see the panel,
 * and two surfaces agreeing on a meaning through a shared protocol is how the
 * shell's other surfaces are built (`docs/design/desktop-chrome.md` §4).
 */
import { contextBridge, ipcRenderer } from 'electron'

/** The channel the mask's click arrives on. */
export const SCRIM_IPC = {
  dismiss: 'dsh-scrim:dismiss',
} as const

contextBridge.exposeInMainWorld('dshScrim', {
  dismiss: (): void => { ipcRenderer.send(SCRIM_IPC.dismiss) },
})
