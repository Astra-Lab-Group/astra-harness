/**
 * Prove a second window exists and talks to the shell.
 *
 * The question §7.7 leaves open after the third commit: `createMainWindow` can be
 * called twice, but whether the second window *works* - registers, resolves its own
 * senders, survives the first window - is not visible from a unit test, because it
 * needs an application.
 *
 * The probe is deliberately narrow. It does not exercise every IPC channel; it asks
 * the three questions that a second window getting wrong would show up as:
 *
 *   1. does the registry hold two records after the second is created?
 *   2. does the second window's page resolve as its own owner?
 *   3. does closing the second leave the first intact?
 *
 * Off unless `DSH_DESKTOP_SECOND_WINDOW_PROBE` names a directory. Like the capture
 * probe it writes rather than prints, because the shell is an application and its
 * answer should survive the run.
 *
 * @module second-window-probe
 */
import { app } from 'electron'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** The record shape the probe reads, reduced to the members it checks. */
export interface ProbeRecord {
  readonly id: number
  readonly window: { isDestroyed(): boolean; close(): void }
  readonly host: { readonly webContents: { id: number } }
}

/** What the probe needs from the shell. */
export interface SecondWindowHooks {
  /** Every registered window, in creation order. */
  windows: () => readonly ProbeRecord[]
  /** Create a second window the way the menu does. */
  openSecond: () => { readonly record?: ProbeRecord; readonly reason?: string }
  /** Resolve which window a sender belongs to. */
  ownerOf: (senderId: number) => number | undefined
}

/** What a run reports, written as one JSON document. */
export interface SecondWindowReport {
  readonly registeredAfterSecond: number
  /** Why no second window was created, when one was not. */
  readonly openReason: string | undefined
  readonly secondOwnerResolves: boolean
  readonly firstSurvivesClose: boolean
  readonly registeredAfterClose: number
  readonly firstStillThere: boolean
}

/**
 * Install the probe.
 *
 * @param hooks - what it may ask the shell to do.
 * @returns a disposer when the probe is on, undefined when it is off.
 */
export function installSecondWindowProbe(hooks: SecondWindowHooks): (() => void) | undefined {
  const configured = process.env.DSH_DESKTOP_SECOND_WINDOW_PROBE
  if (configured === undefined || configured === '') return undefined
  const directory = configured

  const timer = setTimeout(() => {
    void (async () => {
      const before = hooks.windows().length
      // Deliberately discarded: the question is whether the window *registered*,
      // which the registry answers. What the factory returned would only tell us
      // that it ran.
      const opened = hooks.openSecond()
      // The window is created synchronously; give its page a moment to register.
      await new Promise(resolve => setTimeout(resolve, 1500))

      const records = hooks.windows()
      const secondRecord = records.at(-1)
      const report: SecondWindowReport = {
        registeredAfterSecond: records.length,
        openReason: opened.reason,
        secondOwnerResolves:
          secondRecord !== undefined && hooks.ownerOf(secondRecord.host.webContents.id) === secondRecord.id,
        firstSurvivesClose:
          before === 1 && records.length === 2 && records[0] !== undefined && !records[0].window.isDestroyed(),
        registeredAfterClose: 0,
        firstStillThere: false,
      }

      // Closing the second must leave the first registered: §7.4 says a window releases
      // its own views, and nothing about the window beside it.
      secondRecord?.window.close()
      await new Promise(resolve => setTimeout(resolve, 800))
      const afterClose = hooks.windows()
      const final: SecondWindowReport = {
        ...report,
        registeredAfterClose: afterClose.length,
        firstStillThere: afterClose[0] !== undefined,
      }

      writeFileSync(join(directory, 'second-window.json'), JSON.stringify(final, null, 2))
      app.exit(0)
    })()
  }, 6000)

  return () => clearTimeout(timer)
}
