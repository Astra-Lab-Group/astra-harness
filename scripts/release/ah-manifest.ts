/**
 * Write the distro release manifest from the current tree.
 *
 * The manifest is the release's definition: the version this AH release ships
 * for every publishable member. Members are not equalised — the file records
 * what the tree holds now, and `release:verify` proves a checkout still matches
 * it. Tag and commit pins are added by hand where a version alone cannot
 * reproduce a member.
 *
 * Usage: pnpm release:manifest <ah-version>
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { dump } from 'js-yaml'
import { releaseFamily, releaseRoot } from './families.ts'

const root = releaseRoot()
const version = process.argv[2]
if (version === undefined || !/^\d+\.\d+\.\d+$/.test(version)) {
  throw new Error('usage: pnpm release:manifest <major.minor.patch>')
}

const family = releaseFamily('ah')
const members = family.members(root)
const upstream = (JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as { version: string }).version

const pins: Record<string, { version: string; directory: string }> = {}
for (const member of [...members].sort((a, b) => a.name.localeCompare(b.name))) {
  pins[member.name] = { version: member.version, directory: member.directory }
}

const header = [
  `# Astra Harness ${version} — the exact composition this release ships.`,
  '# A member may move between releases: nothing here forces one version across',
  '# the family. Pin a tag or a commit when a version alone cannot reproduce it.',
  '',
].join('\n')

const body = dump({ version, upstream, members: pins }, { lineWidth: 120, noRefs: true })
mkdirSync(resolve(root, 'release'), { recursive: true })
const path = resolve(root, `release/ah-${version}.yaml`)
writeFileSync(path, header + body)
console.log(`wrote ${Object.keys(pins).length} members to ${path}`)
