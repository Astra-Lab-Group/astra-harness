/** Composition status: does the tree still match the release it carries? */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { compositionStatus } from './composition.ts'

const roots: string[] = []

function write(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content)
}

function tree(pins: string | undefined): string {
  const root = mkdtempSync(join(tmpdir(), 'ah-composition-'))
  roots.push(root)
  write(join(root, 'packages/one/one/package.json'), JSON.stringify({ name: 'astra-dsh-one', version: '1.0.0' }))
  write(join(root, 'packages/two/two/package.json'), JSON.stringify({ name: 'astra-dsh-two', version: '2.0.0' }))
  if (pins !== undefined) write(join(root, 'release/ah-0.1.0.yaml'), pins)
  return root
}

const matching = `version: 0.1.0
members:
  "astra-dsh-one":
    version: 1.0.0
  "astra-dsh-two":
    version: 2.0.0
`

afterEach(() => {
  while (roots.length > 0) rmSync(roots.pop()!, { recursive: true, force: true })
})

describe('composition status', () => {
  it('reports no manifest when nothing is pinned', () => {
    expect(compositionStatus(tree(undefined))).toBe('no-manifest')
  })

  it('reports a match when every pin holds', () => {
    expect(compositionStatus(tree(matching))).toBe('matches')
  })

  it('reports a difference when a version drifted or a member is unlisted', () => {
    const drifted = matching.replace('version: 2.0.0', 'version: 2.1.0')
    expect(compositionStatus(tree(drifted))).toBe('differs')

    const partial = `version: 0.1.0
members:
  "astra-dsh-one":
    version: 1.0.0
`
    expect(compositionStatus(tree(partial))).toBe('differs')
  })
})
