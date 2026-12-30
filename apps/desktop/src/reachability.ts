/**
 * Is anything listening at this address?
 *
 * `docs/design/desktop-connections.md` §5.2: a row shows whether its backend
 * answers, and §5.6: an unreachable row names why. Answering that needs one
 * request, not a session - a probe that attached would leave a connection running
 * for a question the user only looked at.
 *
 * Reachability is not authorisation. A host that answers 401 is reachable; the
 * login page is behind the same door. So any HTTP answer counts, and only a
 * transport failure is a failure.
 *
 * The probe is a courtesy. Nothing waits on it: a slow host is not a host the user
 * cannot use, and a click that fails for real reports its own reason.
 *
 * @module reachability
 */

/** What one probe learned. */
export interface Reachability {
  readonly reachable: boolean
  /** Present only when the dial failed, and phrased for a reader rather than a log. */
  readonly failureReason?: string
}

/** How the probe sends its request; injectable so tests need no network. */
export interface ProbeOptions {
  readonly send?: (input: string, init?: RequestInit) => Promise<Response>
  /** How long to wait before calling it unreachable. */
  readonly timeoutMs?: number
}

/**
 * Probe one address.
 *
 * @param url - the backend's endpoint.
 * @param options - request sender and timeout.
 * @returns whether something answered, and why not when nothing did.
 */
export async function probeReachability(url: string, options: ProbeOptions = {}): Promise<Reachability> {
  const send = options.send ?? fetch
  const timeoutMs = options.timeoutMs ?? 2000
  let target: URL
  try {
    target = new URL(url)
  } catch {
    return { reachable: false, failureReason: 'the address is not a URL' }
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    return { reachable: false, failureReason: `unsupported scheme ${target.protocol}` }
  }
  try {
    // HEAD asks "is anything there" without asking for a page. Any status is an
    // answer: the host exists, and whether it admits this caller is a later
    // question the login page answers.
    await send(target.href, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(timeoutMs) })
    return { reachable: true }
  } catch (error) {
    return { reachable: false, failureReason: describeFailure(error, timeoutMs) }
  }
}

/**
 * Turn a transport failure into something a row can show.
 *
 * @param error - whatever the dial threw.
 * @param timeoutMs - the wait that elapsed, for the timeout message.
 * @returns a short phrase naming the failure.
 */
function describeFailure(error: unknown, timeoutMs: number): string {
  if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
    return `no answer within ${String(timeoutMs)} ms`
  }
  if (error instanceof Error && error.message !== '') return error.message
  return 'the connection failed'
}
