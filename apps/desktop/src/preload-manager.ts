/**
 * The manager panel's only contact with the main process.
 *
 * The panel reports what the user did and never decides what it means: whether a
 * choice opens a window, whether a draft is saved, and which field a refusal is
 * about are all the main process's judgement. The panel's job is to say what
 * happened, not to predict it.
 */
import { contextBridge, ipcRenderer } from 'electron'
import { MANAGER_IPC, type ManagerSaveResult } from './manager-ipc.ts'

/** One row as the panel draws it; the panel reads no other field. */
export interface ManagerConnection {
  readonly id: string
  readonly label: string
  readonly url: string
  readonly credential?: string
  readonly role?: string
  readonly trust?: string
  readonly default?: boolean
  readonly reachable?: boolean
  readonly failureReason?: string
}

/** What the panel is given to draw. */
export interface ManagerState {
  readonly connections: readonly ManagerConnection[]
}

/** A draft as the panel holds it, before the main process validates it. */
export interface ManagerDraft {
  readonly id: string
  readonly label: string
  readonly url: string
  readonly credential: string
  readonly role: string
  readonly trust: string
  readonly isDefault: boolean
}

contextBridge.exposeInMainWorld('dshManager', {
  /** Ask for the current state; the panel calls this after mounting and after a change. */
  ready: (): void => { ipcRenderer.send(MANAGER_IPC.ready) },
  /** Close the panel without choosing anything. */
  dismiss: (): void => { ipcRenderer.send(MANAGER_IPC.dismiss) },
  /** Open the entry editor on a new row. */
  add: (): void => { ipcRenderer.send(MANAGER_IPC.add) },
  /** Report a choice; the main process decides what it does. */
  choose: (id: string, action: 'open-in-new-window' | 'switch-in-window'): Promise<void> =>
    ipcRenderer.invoke(MANAGER_IPC.choose, id, action),
  /**
   * Ask for a draft to be saved.
   *
   * The answer carries per-field problems rather than a bare failure, because the
   * form has to point at the field that is wrong - a single "could not save" would
   * leave the user hunting.
   *
   * @param draft - what the form holds.
   * @returns whether it was saved, and what to show if not.
   */
  save: (draft: ManagerDraft): Promise<ManagerSaveResult> =>
    ipcRenderer.invoke(MANAGER_IPC.save, draft) as Promise<ManagerSaveResult>,
  /** Ask for an entry to be removed. */
  remove: (id: string): Promise<ManagerSaveResult> =>
    ipcRenderer.invoke(MANAGER_IPC.remove, id) as Promise<ManagerSaveResult>,
  /** Ask for an entry to become the default. */
  setDefault: (id: string): Promise<ManagerSaveResult> =>
    ipcRenderer.invoke(MANAGER_IPC.setDefault, id) as Promise<ManagerSaveResult>,
  /** @param listener - state recipient. @returns subscription disposer. */
  onState: (listener: (state: ManagerState) => void): (() => void) => {
    const handler = (_event: unknown, state: ManagerState): void => { listener(state) }
    ipcRenderer.on(MANAGER_IPC.state, handler)
    return () => { ipcRenderer.removeListener(MANAGER_IPC.state, handler) }
  },
})
