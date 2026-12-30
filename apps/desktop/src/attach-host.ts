/**
 * A host that already exists.
 *
 * The shell owns a host process in the usual case: it spawns it, it stops it, and every control
 * request travels down a pipe. Attaching removes all of that. The window is the same window; only
 * the owner of the other end changes, and with it the things the shell may do on its behalf:
 *
 *   - it never stops the host, because the host outlives this window and other clients use it;
 *   - it has no local task journal, so an "are tasks active" answer would be a guess, not a fact;
 *   - a dragged file lives on the host's filesystem, and handing the renderer a local path for it
 *     would be a lie. The answer is "not local", which is what `null` means here.
 *
 * Authentication is the host's own token handshake: open the token URL once, keep the cookie the
 * host sets, and navigate to the plain URL afterwards. A host admitted without a token (a loopback
 * attach, where the carrier trusts the socket) simply returns no cookie.
 */
import type { DesktopQuitInspection } from './host-process.ts'

const LOGIN_PATH = '/login'

/** One host to attach to: where it is, and the token that admits this window. */
export interface AttachTarget {
  readonly id?: string
  readonly url: string
  readonly token?: string
}

/**
 * The host's own sign-in page, on the same origin the window is attached to.
 * @param url - Host base URL.
 * @returns The same URL with `/login` as its path.
 */
export function loginUrl(url: string): string {
  const parsed = new URL(url)
  parsed.pathname = LOGIN_PATH
  parsed.search = ''
  return parsed.toString()
}

/** Turns a token URL into the cookie the host issued, exactly as the spawn path does. */
export type HostAuthenticator = (url: string) => Promise<string>

/** What the controller needs before it publishes "ready". */
export interface AttachStartup {
  /** Address of the host the window should show. */
  readonly url: string
  /** Host cookie for that address, absent when the host admitted the window without one. */
  readonly cookie: string | undefined
  /** Boot injections are produced by the spawn handshake; an attached host provides none. */
  readonly injections: readonly unknown[]
}

/**
 * Append the launch token to a host URL.
 * @param url - Base address of the host.
 * @param token - Launch token the host will exchange for a cookie.
 * @returns The address to open once.
 */
export function tokenUrl(url: string, token: string): string {
  const parsed = new URL(url)
  parsed.searchParams.set('token', token)
  return parsed.toString()
}

export class DesktopAttachHost {
  private ready = false

  /**
   * @param target - Host address and optional token.
   * @param authenticate - Token handshake, injected so the shell's own implementation is reused.
   */
  constructor(
    private readonly target: AttachTarget,
    private readonly authenticate: HostAuthenticator,
  ) {}

  /**
   * Perform the handshake and report the address the window should load.
   * @returns Startup record consumed by the backend controller.
   */
  async start(): Promise<AttachStartup> {
    let cookie: string | undefined
    if (this.target.token !== undefined) {
      // A stale token is the normal case, not an error: the host regenerates it every boot.
      cookie = await this.authenticate(tokenUrl(this.target.url, this.target.token)).catch(() => undefined)
    }
    this.ready = true
    // No cookie means the native wall text, which a window with no address bar cannot act on.
    // The gate's sign-in page is the surface a human can use; its redirect mints the cookie.
    return { url: cookie === undefined ? loginUrl(this.target.url) : this.target.url, cookie, injections: [] }
  }

  /**
   * Do nothing: this window does not own the host, and stopping it would cut off every other
   * client attached to the same one.
   */
  async stop(): Promise<void> {
    this.ready = false
  }

  /**
   * Whether a desktop update may install now.
   * @returns Always false — an attached host is not this shell's to update.
   */
  async updateTasks(): Promise<boolean> {
    return false
  }

  /**
   * What quitting now would interrupt. The host keeps running after this window closes, so there is
   * nothing for this shell to warn about.
   * @returns No active and no scheduled work owned by this window.
   */
  async inspectQuit(): Promise<DesktopQuitInspection> {
    return { activeTasks: false, scheduledTasks: false }
  }

  /**
   * Resolve a dragged resource to a local path.
   * @returns Always null: the file is on the host's filesystem, not this one's.
   */
  async resolveDragResource(): Promise<null> {
    return null
  }

  /** Whether {@link start} has completed. */
  get attached(): boolean {
    return this.ready
  }
}
