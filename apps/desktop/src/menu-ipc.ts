/**
 * IPC names for the connection menu surface.
 *
 * Shared by the preload (which invokes) and the main process (which handles), so
 * a renamed channel is a compile error rather than a message that goes nowhere.
 *
 * @module menu-ipc
 */
import { MENU_ROWS_CHANNEL } from './menu-view.ts'

export const MENU_IPC = {
  /** Main → menu: the rows to draw. */
  rows: MENU_ROWS_CHANNEL,
  /** Menu → main: an entry and an action were chosen. */
  choose: 'dsh-desktop:menu-choose',
  /** Menu → main: close the menu. */
  dismiss: 'dsh-desktop:menu-dismiss',
  /** Menu → main: open the connection manager. */
  manage: 'dsh-desktop:menu-manage',
} as const
