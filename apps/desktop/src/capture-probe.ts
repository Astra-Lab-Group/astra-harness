/**
 * Capture the shell's surfaces for review, without taking a desktop screenshot.
 *
 * Off unless `DSH_DESKTOP_CAPTURE_DIR` names a directory.
 *
 * Two kinds of capture, because they answer different questions:
 *
 *   a window's own `capturePage` is the composite - page, rail, scrim, panel, in
 *   the order the user sees them. This is the only way to tell whether a
 *   translucent mask actually dims the page rather than covering it;
 *
 *   a single view's `capturePage` is that surface alone, on a blank background,
 *   which is what a layout review needs.
 *
 * A scrim captured alone is black by construction: it is a translucent fill over
 * nothing. That is not a defect in the mask - it is why the composite matters.
 *
 * @module capture-probe
 */
import { app, BrowserWindow, type WebContents } from 'electron'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** What the shell can do for the probe, so it need not reach inside. */
export interface CaptureHooks {
  /** Open the connection manager, exactly as the rail menu does. */
  openManager?: () => void
  /** Surfaces beside the window, read lazily so late bindings are visible. */
  views?: () => {
    rail?: WebContents | undefined
    manager?: WebContents | undefined
    scrim?: WebContents | undefined
    menu?: WebContents | undefined
    host?: WebContents | undefined
  }
}

/**
 * Install the probe.
 *
 * @param hooks - what it may ask the shell to do.
 * @returns a disposer when the probe is on, undefined when it is off.
 */
export function installCaptureProbe(hooks: CaptureHooks = {}): (() => void) | undefined {
  const configured = process.env.DSH_DESKTOP_CAPTURE_DIR
  if (configured === undefined || configured === '') return undefined
  const directory = configured

  const save = async (contents: WebContents | undefined, name: string): Promise<void> => {
    if (contents === undefined || contents.isDestroyed()) return
    try {
      const image = await contents.capturePage()
      if (image.isEmpty()) return
      writeFileSync(join(directory, `${name}.png`), image.toPNG())
    } catch {
      // A view that vanished between the listing and the capture is not a finding.
    }
  }

  const wait = (ms: number): Promise<void> => new Promise((resolve) => { setTimeout(resolve, ms) })


  /**
 * Wait until the panel has drawn something.
 *
 * The panel's own DOM is the signal rather than a delay: it is exact, so a review never
 * waits longer than the state needs, and it cannot be wrong in the way a constant can -
 * too short for a slow probe, long enough to tax every run.
 *
 * @param manager - the manager's webContents, or undefined when there is none.
 * @param timeoutMs - how long to keep asking before giving up.
 */
  const waitForRows = async (manager: WebContents | undefined, timeoutMs = 8000): Promise<void> => {
    if (manager === undefined || manager.isDestroyed()) return
    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline) {
      try {
      // A row, not any content: the empty state is a child of `.panel__body` too, so
      // asking whether it has children returns on the first poll and captures the empty
      // panel again - the same symptom as the fixed delay, for a different reason.
        const drawn = await manager.executeJavaScript('document.querySelector(\'.row\') !== null')
        if (drawn === true) return
      } catch {
      // The page went away between the listing and the wait. `save` treats the same
      // condition as "not a finding", so there is nothing to report here.
        return
      }
      await wait(150)
    }
  }

  const shoot = async (): Promise<void> => {
    const windows = BrowserWindow.getAllWindows().filter(window => !window.isDestroyed())

    // 1. Before the overlay: each window as composed, plus its surfaces alone.
    for (const [index, window] of windows.entries()) {
      await save(window.webContents, `01-window-${String(index + 1)}`)
    }
    const before = hooks.views?.()
    await save(before?.host, '02-host')
    await save(before?.rail, '03-rail')

    // 2. Open the overlay the way a user does, then capture the composite first:
    //    the composite is what shows whether the mask dims or hides.
    hooks.openManager?.()
    const after = hooks.views?.()
    // The panel answers `ready` by reading the connections and probing each one for
    // reachability, so how long the rows take depends on the entries. Waiting a fixed
    // 900ms guessed, and guessed wrong for a file with rows: the capture showed an
    // empty panel and two rounds were spent chasing the reader for a timing problem.
    await waitForRows(after?.manager)
    for (const [index, window] of windows.entries()) {
      if (!window.isDestroyed()) await save(window.webContents, `04-window-overlay-${String(index + 1)}`)
    }
    await save(after?.manager, '05-manager')
    await save(after?.scrim, '06-scrim')
    app.quit()
  }

  // Long enough for a first paint; short enough that a review does not wait on it.
  const timer = setTimeout(() => { void shoot() }, 6000)
  return () => { clearTimeout(timer) }
}
