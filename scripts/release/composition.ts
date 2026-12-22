/**
 * Does this tree match what the release manifest pins?
 *
 * The distribution ships a combination, not a version: `release/ah-<ver>.yaml`
 * names every publishable member and the version that release carries. A build
 * from this tree announces itself as released only when the tree still matches
 * that file; anything else is a local build.
 *
 * This module deliberately reads the manifest itself instead of importing the
 * release family: the client build environment is imported by the release
 * tooling, and a cycle there would be worse than the few lines it saves.
 */

import { globSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { load as loadYaml } from 'js-yaml'

/** How the tree relates to the release it claims to be. */
export type CompositionStatus = 'no-manifest' | 'matches' | 'differs'

/** Versions a release pins, by package name. */
type Pins = ReadonlyMap<string, string>

/** Read the single release manifest, if the tree carries one. */
function releasePins(root: string): Pins | undefined {
  const files = globSync('release/ah-*.yaml', { cwd: root })
  const [file] = files
  if (files.length !== 1 || file === undefined) return undefined
  const parsed: unknown = loadYaml(readFileSync(resolve(root, file), 'utf8'))
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined
  const members = (parsed as Record<string, unknown>).members
  if (members === null || typeof members !== 'object' || Array.isArray(members)) return undefined
  const pins = new Map<string, string>()
  for (const [name, pin] of Object.entries(members as Record<string, unknown>)) {
    if (pin !== null && typeof pin === 'object' && !Array.isArray(pin)) {
      const version = (pin as Record<string, unknown>).version
      if (typeof version === 'string') pins.set(name, version)
    }
  }
  return pins
}

/** Every publishable member the tree holds. */
function treeVersions(root: string): Map<string, string> {
  const versions = new Map<string, string>()
  for (const pattern of ['packages/*/*/package.json', 'apps/*/package.json']) {
    for (const file of globSync(pattern, { cwd: root })) {
      const manifest = JSON.parse(readFileSync(resolve(root, file), 'utf8')) as Record<string, unknown>
      if (manifest.private === true) continue
      const name = manifest.name
      const version = manifest.version
      if (typeof name === 'string' && typeof version === 'string') versions.set(name, version)
    }
  }
  return versions
}

/**
 * Compare the tree with the release it carries.
 * @param root - repository root.
 * @returns `no-manifest` when nothing is pinned, otherwise whether it matches.
 */
export function compositionStatus(root: string): CompositionStatus {
  const pins = releasePins(root)
  if (pins === undefined) return 'no-manifest'
  const tree = treeVersions(root)
  if (tree.size !== pins.size) return 'differs'
  for (const [name, version] of pins) {
    if (tree.get(name) !== version) return 'differs'
  }
  return 'matches'
}
