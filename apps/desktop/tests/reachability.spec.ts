import { expect, it, vi } from 'vitest'

/**
 * Reachability, as the welcome page and the manager draw it.
 *
 * `docs/design/desktop-connections.md` §5.2 fixes what a row shows; §5.6 fixes
 * that an unreachable row keeps its actions and names its reason. Neither says how
 * the answer is obtained, and this module is the answer to that: a dial that does
 * not attach, so asking "is this reachable" never leaves a session running.
 *
 * The probe is a courtesy, not a gate. A launch must not wait on it: a host that
 * is slow to answer is not a host the user cannot use, and the row already says
 * what happened when a click fails for real.
 */

const { probeReachability } = await import('../src/reachability.ts')

/** A fetch stand-in that resolves, refuses, or throws. */
function responder(behaviour: 'ok' | 'refused' | 'timeout') {
  return vi.fn(async () => {
    if (behaviour === 'timeout') throw Object.assign(new Error('timed out'), { name: 'TimeoutError' })
    if (behaviour === 'refused') return new Response(null, { status: 503 })
    return new Response('{}', { status: 200 })
  })
}

it('reports an answered host as reachable, whatever it answered', async () => {
  // A 401 or a 503 still proves something is listening; reachability is not
  // authorisation, and the login page is reached through the same door.
  for (const status of [200, 401, 403, 503]) {
    const result = await probeReachability('http://orchestrator.example:9901', {
      send: vi.fn(async () => new Response(null, { status })),
    })
    expect(result.reachable, String(status)).toBe(true)
  }
})

it('reports a refused dial with its reason', async () => {
  // A transport failure - nothing listening - is the case that makes a row
  // unreachable. A 503 is not it: the host answered, so it is reachable.
  const refused = vi.fn(async () => { throw Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }) })
  const result = await probeReachability('http://orchestrator.example:9901', { send: refused as never })
  expect(result.reachable).toBe(false)
  expect(result.failureReason).toContain('ECONNREFUSED')
})

it('reports a timeout with a reason rather than waiting forever', async () => {
  const result = await probeReachability('http://orchestrator.example:9901', { send: responder('timeout') as never })
  expect(result.reachable).toBe(false)
  expect(result.failureReason).toBeDefined()
})

it('reports an address it cannot parse as unreachable, not as an exception', async () => {
  const result = await probeReachability('not a url', { send: responder('ok') as never })
  expect(result.reachable).toBe(false)
  expect(result.failureReason).toBeDefined()
})

it('never attaches: no session outlives the question', async () => {
  const send = responder('ok')
  await probeReachability('http://orchestrator.example:9901', { send: send as never })
  expect(send).toHaveBeenCalledOnce()
  const [, init] = send.mock.calls[0] as unknown as [string, RequestInit]
  // A HEAD with a timeout: the smallest request that answers "is anything there".
  expect(init.method).toBe('HEAD')
  expect(init.signal).toBeDefined()
})
