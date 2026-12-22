import { describe, expect, it } from 'vitest'
import {
  defaultConnectionsPath,
  parseConnections,
  serialiseConnections,
  type ConnectionEntry,
} from '../src/connections.js'

/**
 * The document is the contract. Every assertion here comes from
 * `docs/design/desktop-connections.md` §7.1, so a change to the shape has to
 * change the document first.
 */

const SCHEME = `(connections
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
      (label "Local")
      (kind attach)
      (url "http://127.0.0.1:9901")
      (default #t))))
`

describe('S-expression connections file', () => {
  it('reads entries in order and normalises the url', () => {
    const entries = parseConnections(SCHEME)
    const [first, second] = entries
    expect(entries).toHaveLength(2)
    expect(first?.id).toBe('iris-sl00')
    expect(first?.kind).toBe('attach')
    expect(first?.label).toBe('Iris at dev-node')
    expect(first?.role).toBe('orchestrator')
    expect(first?.trust).toBe('sdwan')
    expect(first?.url).toBe('http://host.example.internal:9901')
    expect(second?.default).toBe(true)
  })

  it('reads a one-entry document', () => {
    // The arity trap: `(entries (connection ...))` is exactly two long, so a
    // reader that decides "field" versus "collection" by length finds no
    // records here. Two or more entries hide the bug entirely.
    const one = `(connections
  (schema 1)
  (entries
    (connection
      (id only)
      (kind attach)
      (url "http://127.0.0.1:9901"))))
`
    const entries = parseConnections(one)
    expect(entries).toHaveLength(1)
    expect(entries[0]?.id).toBe('only')
  })

  it('reads an empty collection', () => {
    expect(parseConnections('(connections (schema 1) (entries))')).toEqual([])
  })

  it('keeps a boolean out of text fields', () => {
    // The text trap: `#f` through a text helper becomes the string "false".
    const document = `(connections
  (schema 1)
  (entries
    (connection
      (id a)
      (kind attach)
      (url "http://127.0.0.1:9901")
      (default #f))))
`
    expect(parseConnections(document)[0]?.default).toBeUndefined()
  })

  it('rejects a document whose head is not connections', () => {
    expect(() => parseConnections('(registry (agents))'))
      .toThrow(/must be an? \(connections/)
  })

  it('rejects an unknown field rather than ignoring it', () => {
    // No backward compatibility: a field this version does not know is an
    // error, so a newer writer's document cannot be silently half-read.
    const document = `(connections
  (schema 1)
  (entries
    (connection
      (id a)
      (kind attach)
      (url "http://127.0.0.1:9901")
      (future-field 1))))
`
    expect(() => parseConnections(document)).toThrow(/unknown field/)
  })

  it('rejects an attach entry with no url', () => {
    expect(() => parseConnections('(connections (schema 1) (entries (connection (id x) (kind attach))))'))
      .toThrow('attach without a url')
  })

  it('rejects a non-http url', () => {
    expect(() => parseConnections('(connections (schema 1) (entries (connection (id a) (kind attach) (url "file:///etc/passwd"))))'))
      .toThrow('must be http')
  })

  it('rejects duplicate ids', () => {
    const document = `(connections
  (schema 1)
  (entries
    (connection (id a) (kind attach) (url "http://127.0.0.1:1"))
    (connection (id a) (kind attach) (url "http://127.0.0.1:2"))))
`
    expect(() => parseConnections(document)).toThrow('duplicate id')
  })

  it('rejects two entries marked default', () => {
    // Silently picking one would make the launch target depend on file order.
    const document = `(connections
  (schema 1)
  (entries
    (connection (id a) (kind attach) (url "http://127.0.0.1:1") (default #t))
    (connection (id b) (kind attach) (url "http://127.0.0.1:2") (default #t))))
`
    expect(() => parseConnections(document)).toThrow(/more than one entry is marked default/)
  })
})

describe('serialisation', () => {
  const entries: ConnectionEntry[] = [
    {
      id: 'iris-sl00',
      label: 'Iris at dev-node',
      kind: 'attach',
      role: 'orchestrator',
      trust: 'sdwan',
      url: 'http://host.example.internal:9901',
      credential: 'env:ATTACH_TOKEN',
    },
    { id: 'local', label: 'Local', kind: 'attach', url: 'http://127.0.0.1:9901', default: true },
  ]

  it('round-trips through parse', () => {
    const text = serialiseConnections(entries)
    expect(parseConnections(text)).toEqual(entries)
  })

  it('writes the documented document head and collection field', () => {
    const text = serialiseConnections(entries)
    expect(text.startsWith('(connections')).toBe(true)
    expect(text).toContain('(entries')
    // A JSON document would contain braces; this asserts the format, not that
    // the text merely happens to parse.
    expect(text.includes('{')).toBe(false)
  })

  it('writes booleans as #t, never true', () => {
    const text = serialiseConnections(entries)
    expect(text).toContain('(default #t)')
    expect(text).not.toContain('true')
  })

  it('round-trips an entry set with no default', () => {
    const withoutDefault = entries.map(({ default: _ignored, ...rest }) => rest)
    expect(parseConnections(serialiseConnections(withoutDefault))).toEqual(withoutDefault)
  })

  it('round-trips a single entry', () => {
    const single = [entries[0]!]
    expect(parseConnections(serialiseConnections(single))).toEqual(single)
  })
})

describe('connections path', () => {
  it('is a .scm file under XDG_CONFIG_HOME', () => {
    expect(defaultConnectionsPath({ XDG_CONFIG_HOME: '/tmp/cfg' }))
      .toBe('/tmp/cfg/@deepseek-ai/dsh-desktop/connections.scm')
  })
})
