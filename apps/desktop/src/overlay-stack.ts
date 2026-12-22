/**
 * The shell's overlay stack: what happens when the manager opens.
 *
 * `docs/design/desktop-connections.md` §5.10-§5.11. The order matters in both
 * directions:
 *
 *   opening  disables the surfaces underneath *before* the panel appears, so a
 *            click can never land on an interactive page the user has stopped
 *            looking at;
 *   closing  hides the panel *before* re-enabling them, for the same reason in
 *            reverse - a page that became interactive while the panel was still
 *            up would be a page the user could click through.
 *
 * The connection menu does not use this. It replaces the page rather than covering
 * it, and hiding is the right answer there; keeping the two behaviours in separate
 * modules is what stops one from being applied to the other.
 *
 * @module overlay-stack
 */

/** The surfaces an overlay disables while it is up. */
export interface OverlaySurfaces {
  /**
   * The page layer: stays rendered, stops accepting input.
   *
   * Optional because the welcome window's page layer is a view like any other, but a
   * window that has not connected has no rail and no separate host to disable - and
   * the overlay still has to work there, because that is where a first-time user adds
   * a connection.
   */
  readonly host?: { setInert(inert: boolean): void } | undefined
  /** The rail: present only after a connection exists. */
  readonly rail?: { setEnabled(enabled: boolean): void } | undefined
  /** The mask: translucent, and the dismissal target. */
  readonly scrim: { open(): void; close(): void }
  /** The panel itself. */
  readonly manager: { open(): void; close(): void }
}

/** Open and close the overlay, in the order §5.10 requires. */
export interface OverlayStack {
  /** Show the panel over a dimmed, inert window. */
  open(): void
  /** Dismiss the panel and give the window back. */
  close(): void
  /** @returns whether the panel is currently up. */
  isOpen(): boolean
}

/**
 * Create the stack.
 *
 * @param surfaces - the parts it coordinates.
 * @returns the open/close pair, with the ordering the design fixes.
 */
export function createOverlayStack(surfaces: OverlaySurfaces): OverlayStack {
  let open = false
  return {
    open(): void {
      // Idempotent: a second click on the rail must not stack a second panel or
      // replay the disable sequence.
      if (open) return
      open = true
      surfaces.rail?.setEnabled(false)
      surfaces.host?.setInert(true)
      surfaces.scrim.open()
      surfaces.manager.open()
    },
    close(): void {
      if (!open) return
      open = false
      surfaces.manager.close()
      surfaces.scrim.close()
      surfaces.host?.setInert(false)
      surfaces.rail?.setEnabled(true)
    },
    isOpen(): boolean {
      return open
    },
  }
}
