import { describe, expect, it } from 'vitest'
import { parseConnections, resolveAttachTarget, resolveCredential } from '../src/connections.js'

/**
 * Resolution behaviour. Unchanged by the storage move except for where the
 * entries come from — these assertions came from the YAML spec and must keep
 * holding against the S-expression reader.
 */
const FILE = `(connections
  (schema 1)
  (entries
    (connection
      (id iris-sl00)
      (label "Iris at dev-node")
      (kind attach)
      (role orchestrator)
      (trust sdwan)
      (url "http://host.example.internal:9901/")
      (credential env:ATTACH_TOKEN))
    (connection
      (id local)
      (kind spawn)
      (default #t))))
`

describe('attach resolution', () => {
  const env = { ATTACH_TOKEN: 'secret-token' }
  const connections = parseConnections(FILE)

  it('attaches by id and carries the token from the environment', () => {
    const result = resolveAttachTarget({ argv: ['--attach', 'iris-sl00'], connections, env })
    expect(result).toMatchObject({ kind: 'attach', token: 'secret-token' })
    if (result.kind === 'attach') expect(result.entry.id).toBe('iris-sl00')
  })

  it('attaches to a url named on the command line without a file entry', () => {
    const result = resolveAttachTarget({ argv: ['--attach', 'http://192.0.2.11:9901/'], connections, env })
    expect(result).toMatchObject({ kind: 'attach', entry: { url: 'http://192.0.2.11:9901' } })
    if (result.kind === 'attach') expect(result.token).toBeUndefined()
  })

  it('spawns when nothing is asked for and no attach entry is default', () => {
    expect(resolveAttachTarget({ argv: [], connections, env })).toEqual({ kind: 'spawn' })
  })

  it('uses the default attach entry when no flag is given', () => {
    const withDefault = parseConnections(FILE.replace('(kind spawn)\n      (default #t)', '(kind attach)\n      (url "http://127.0.0.1:9901")\n      (default #t)'))
    const result = resolveAttachTarget({ argv: [], connections: withDefault, env })
    expect(result.kind).toBe('attach')
  })

  it('refuses to guess: unknown id, spawn entry, missing flag value', () => {
    expect(resolveAttachTarget({ argv: ['--attach', 'nope'], connections, env }))
      .toMatchObject({ kind: 'invalid' })
    expect(resolveAttachTarget({ argv: ['--attach', 'local'], connections, env }))
      .toMatchObject({ kind: 'invalid' })
    expect(resolveAttachTarget({ argv: ['--attach'], connections, env }))
      .toMatchObject({ kind: 'invalid' })
  })

  it('fails closed when the credential cannot be resolved', () => {
    const result = resolveAttachTarget({ argv: ['--attach', 'iris-sl00'], connections, env: {} })
    expect(result.kind).toBe('invalid')
    if (result.kind === 'invalid') expect(result.reason).toContain('ATTACH_TOKEN')
  })

  it('reports a keyring reference as the shell\u2019s job, not as absent authentication', () => {
    expect(resolveCredential('keyring:dsh/iris-sl00')).toMatchObject({ unavailable: expect.stringContaining('keyring') })
    expect(resolveCredential(undefined)).toEqual({})
    expect(resolveCredential('literal-token')).toMatchObject({ unavailable: expect.stringContaining('unsupported') })
  })
})
