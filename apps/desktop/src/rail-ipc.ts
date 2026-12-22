/**
 * IPC names for the rail and the connection menu.
 *
 * Shared by the preload (which invokes) and the main process (which handles), so a
 * renamed channel is a type error rather than a message that silently goes nowhere.
 *
 * @module rail-ipc
 */

export const RAIL_IPC = {
  /** Rail → main: open or close the connection menu. */
  menuSet: 'dsh-desktop:rail-menu-set',
  /** Main → rail: the menu's current state, including changes the rail did not make. */
  menuState: 'dsh-desktop:rail-menu-state',
  /**
   * Main → rail: whether the rail accepts input.
   *
   * An overlay covers the window, so the rail dims with the page and stops
   * responding. It stays visible: a hole where a column of chrome used to be
   * would read as a rendering fault, not as a dimmed window.
   */
  enabled: 'dsh-desktop:rail-enabled',
} as const
