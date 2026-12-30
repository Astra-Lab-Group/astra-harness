import { describe, expect, it, vi } from 'vitest'
import { DesktopAttachHost, tokenUrl } from '../src/attach-host.js'

describe('attaching to an existing host', () => {
  it('builds a token url without disturbing the address', () => {
    expect(tokenUrl('http://host.example.internal:9901', 'abc123'))
      .toBe('http://host.example.internal:9901/?token=abc123')
    expect(tokenUrl('http://127.0.0.1:9901/ui', 'a b'))
      .toBe('http://127.0.0.1:9901/ui?token=a+b')
  })

  it('keeps the cookie the host issues, and provides no boot injections', async () => {
    const authenticate = vi.fn(async () => 'dsh_session=xyz')
    const host = new DesktopAttachHost({ id: 'iris', url: 'https://iris.example:9901', token: 'tok' }, authenticate)

    const ready = await host.start()

    expect(authenticate).toHaveBeenCalledWith('https://iris.example:9901/?token=tok')
    expect(ready).toEqual({
      url: 'https://iris.example:9901',
      cookie: 'dsh_session=xyz',
      injections: [],
    })
  })

  it('attaches without a token when the host admits the socket', async () => {
    const authenticate = vi.fn(async () => 'unused')
    const host = new DesktopAttachHost({ id: 'local', url: 'http://127.0.0.1:9901' }, authenticate)

    const ready = await host.start()

    expect(authenticate).not.toHaveBeenCalled()
    expect(ready.cookie).toBeUndefined()
  })

  it('refuses to speak for the host it does not own', async () => {
    const host = new DesktopAttachHost({ url: 'http://127.0.0.1:9901' }, async () => 'unused')
    await host.start()

    expect(await host.updateTasks()).toBe(false)
    expect(await host.inspectQuit()).toEqual({ activeTasks: false, scheduledTasks: false })
    expect(await host.resolveDragResource()).toBeNull()

    await host.stop()
    expect(host.attached).toBe(false)
  })
})
