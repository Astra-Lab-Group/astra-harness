/**
 * Two entries, written by the serializer the parser is paired with.
 *
 * The second-window probe needs a connections file with more than one entry. Writing
 * it by hand risks a document the parser rejects, which would stop the run before the
 * question is asked - and the format is the parser's business, not the probe's.
 *
 * This uses `serialiseConnections`, the function whose round-trip the store already
 * tests, so the fixture cannot drift from what the application reads.
 *
 * Off unless `DSH_DESKTOP_TWO_CONNECTIONS` names a file to write.
 *
 * @module two-connections-fixture
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { defaultConnectionsPath, serialiseConnections, type ConnectionEntry } from './connections.ts'

/** The two entries: different ids, so "the other one" is well defined. */
export const TWO_CONNECTIONS: readonly ConnectionEntry[] = [
  { id: 'first', kind: 'attach', url: 'http://orchestrator.example:9901', label: 'First backend', default: true },
  { id: 'second', kind: 'attach', url: 'http://orchestrator-b.example:9901', label: 'Second backend' },
]

/**
 * Write the fixture if configured.
 *
 * @returns the path written, or undefined when the probe is off.
 */
export function writeTwoConnectionsFixture(): string | undefined {
  const configured = process.env.DSH_DESKTOP_TWO_CONNECTIONS
  if (configured === undefined || configured === '') return undefined
  // The configured value is a configuration root, not the file: the probe passes a
  // directory and the file lives in the application's own subdirectory beneath it.
  // Asking `defaultConnectionsPath` rather than rebuilding the path is the point -
  // rebuilding it is what dropped a level and produced a file nothing reads.
  const path = configured.endsWith('.scm')
    ? configured
    : defaultConnectionsPath({ ...process.env, XDG_CONFIG_HOME: configured })
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, serialiseConnections(TWO_CONNECTIONS))
  return path
}
