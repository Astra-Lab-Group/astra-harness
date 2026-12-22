/**
 * IPC names for the connection manager.
 *
 * Shared by the preload (which invokes) and the main process (which handles), so a
 * renamed channel is a type error rather than a message that silently goes nowhere.
 *
 * It lives apart from the preload for a hard reason: the main process is an ES
 * module and `electron`'s named exports are not available to it at load time.
 * Importing the preload module from `main.ts` pulled `contextBridge` into the main
 * process's module graph and the application failed to start.
 *
 * @module manager-ipc
 */

export const MANAGER_IPC = {
  /** Manager → main: the panel has mounted and wants its state. */
  ready: 'dsh-manager:ready',
  /** Main → manager: the rows to draw. */
  state: 'dsh-manager:state',
  /** Manager → main: close the panel without choosing. */
  dismiss: 'dsh-manager:dismiss',
  /** Manager → main: open the entry editor. */
  add: 'dsh-manager:add',
  /** Manager → main: a row was chosen. */
  choose: 'dsh-manager:choose',
  /** Manager → main: a draft was edited; the main process decides if it is saved. */
  save: 'dsh-manager:save',
  /** Manager → main: the entry being edited should be removed. */
  remove: 'dsh-manager:remove',
  /** Manager → main: mark an entry as the default. */
  setDefault: 'dsh-manager:set-default',
} as const

/** The outcome of asking to save a draft. */
export interface ManagerSaveResult {
  readonly ok: boolean
  /** One message per field the main process refused. */
  readonly problems?: readonly { readonly field: string; readonly message: string }[]
}
