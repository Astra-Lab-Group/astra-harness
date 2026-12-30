/**
 * The astra-harness bundle is the layer that may replace an upstream row, and
 * this file pins how that replacement works.
 *
 * `applyPatches` skips any patch whose `name` differs from the target row's, so
 * a same-id row carrying our package name is dropped with a warning rather than
 * replacing anything. The only working replacement is: disable the upstream row
 * by id, then mount ours under its own id. Both must be here, and the upstream
 * id must appear in the disable list or the profile starts with the upstream
 * plugin and ours both providing the same Cordis service.
 */

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as yaml from 'js-yaml'
import { applyEntryPatches, entryListSchema } from '@deepseek-ai/cordis-plugin-include'

interface Row {
  readonly id?: string
  readonly name?: string
  readonly disabled?: unknown
}

interface Patch {
  readonly id?: string
  readonly insert?: readonly Row[]
  readonly disabled?: unknown
}

const root = fileURLToPath(new URL('..', import.meta.url))

function parsePatch(path: string): Patch[] {
  const parsed = yaml.load(readFileSync(path, 'utf8'), { schema: entryListSchema })
  if (!Array.isArray(parsed)) throw new TypeError(`${path} must parse to a patch list`)
  return parsed as Patch[]
}

/** Upstream row id -> the package this bundle mounts in its place. */
const REPLACED: Readonly<Record<string, string>> = {
  session: '@astra-lab-group/astra-dsh-session',
  credentials: '@astra-lab-group/astra-dsh-credentials/plugin',
  sandbox: '@astra-lab-group/astra-dsh-sandbox/plugin',
  'compaction-basic': '@astra-lab-group/astra-dsh-compaction',
}

describe('astra-harness bundle', () => {
  it('declares a parseable patch list through the dsh.bundle.patch manifest field', () => {
    const manifest = JSON.parse(
      readFileSync(resolve(root, 'package.json'), 'utf8'),
    ) as {
      dependencies?: Record<string, string>
      dsh?: { bundle?: { patch?: string } }
    }
    expect(manifest.dsh?.bundle?.patch).toBe('./cordis.patch.yml')
    expect(() => parsePatch(resolve(root, manifest.dsh!.bundle!.patch!))).not.toThrow()
  })

  it('replaces an upstream row by disabling it and mounting ours', () => {
    const patches = parsePatch(resolve(root, 'cordis.patch.yml'))
    const inserted = patches.flatMap(patch => patch.insert ?? [])
    const byId = new Map(inserted.map(row => [row.id, row]))

    for (const [upstreamId, ourName] of Object.entries(REPLACED)) {
      const disable = patches.find(patch => patch.id === upstreamId)
      expect(disable, `${upstreamId} must be disabled before ours mounts`).toBeDefined()
      expect(disable?.disabled, `${upstreamId} must be disabled`).toBe(true)
      // A same-id row naming our package is what `applyPatches` silently drops.
      expect(byId.get(upstreamId), `${upstreamId} must not be inserted under its upstream id`)
        .toBeUndefined()
      const ours = inserted.filter(row => row.name === ourName)
      expect(ours.length, `${ourName} must mount once`).toBe(1)
    }
  })

  it('actually replaces them when composed over the upstream base', () => {
    const base = parsePatch(resolve(root, '../base/cordis.patch.yml'))
    const ours = parsePatch(resolve(root, 'cordis.patch.yml'))
    const warnings: string[] = []
    const entries = applyEntryPatches(
      [],
      [...base, ...ours] as never,
      (message: string) => { warnings.push(message) },
    ) as unknown as Row[]

    expect(warnings, 'no patch is skipped as a name mismatch').toEqual([])
    const enabled = entries.filter(row => row.disabled !== true)
    for (const [upstreamId, ourName] of Object.entries(REPLACED)) {
      expect(enabled.some(row => row.id === upstreamId), `${upstreamId} stays off`).toBe(false)
      expect(enabled.filter(row => row.name === ourName).length, `${ourName} is on`).toBe(1)
    }
  })
})
