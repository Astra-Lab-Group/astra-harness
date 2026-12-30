import { expect, it } from 'vitest'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * Writing the connections file without losing it.
 *
 * `docs/design/desktop-connections.md` §3: the file is this repository's config
 * SSOT format and its shape is fixed. §4.2: a write happens only while editing an
 * entry, and a failed dial never touches the file.
 *
 * The store already knows how to serialise and how to parse; what was missing was
 * the act of putting bytes on disk. Two properties matter for that act, and both
 * are about what happens when something goes wrong:
 *
 *   the write is atomic - a half-written file is a store the next launch cannot
 *   parse, and the user's connections are the one thing here they cannot rebuild;
 *
 *   the write validates first - refusing to persist entries that the parser would
 *   reject keeps a bad edit from becoming a broken launch.
 */

const { writeConnections, readConnections, serialiseConnections } = await import('../src/connections.ts')

/** A store path in a fresh directory, so tests never touch the real one. */
function store(): { dir: string; path: string } {
  const dir = mkdtempSync(join(tmpdir(), 'connection-store-'))
  return { dir, path: join(dir, 'connections.scm') }
}

const entry = (over: Record<string, unknown> = {}) => ({
  id: 'orchestrator-a',
  label: 'Orchestrator A',
  kind: 'attach' as const,
  url: 'http://orchestrator.example:9901',
  ...over,
})

it('round-trips what it writes', () => {
  const { path } = store()
  const entries = [entry(), entry({ id: 'local', label: 'Local', url: 'http://127.0.0.1:9901', default: true })]
  writeConnections(path, entries)
  expect(readConnections(path)).toEqual(entries)
})

it('refuses entries the parser would reject, rather than persisting them', () => {
  const { path } = store()
  // Two defaults: the parser refuses this, so the write must too. Persisting it
  // would leave a store that cannot be read on the next launch.
  expect(() => { writeConnections(path, [entry({ default: true }), entry({ id: 'b', default: true })]) })
    .toThrow(/default/u)
})

it('leaves an existing store untouched when it refuses', () => {
  const { path } = store()
  writeConnections(path, [entry()])
  const before = readFileSync(path, 'utf8')
  try { writeConnections(path, [entry({ default: true }), entry({ id: 'b', default: true })]) } catch { /* expected */ }
  expect(readFileSync(path, 'utf8')).toBe(before)
})

it('writes through a temporary file, so a crash cannot leave half a document', () => {
  const { dir, path } = store()
  // A stale temporary from an interrupted write must not become the store.
  writeFileSync(join(dir, 'connections.scm.tmp'), 'leftover', 'utf8')
  writeConnections(path, [entry()])
  expect(readConnections(path)).toHaveLength(1)
})

it('serialises a document the parser accepts', () => {
  const text = serialiseConnections([entry()])
  expect(text.trimStart().startsWith('(connections')).toBe(true)
  expect(text).toContain('(schema 1)')
  expect(text).toContain('(connection')
})
