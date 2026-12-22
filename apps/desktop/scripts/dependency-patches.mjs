/**
 * Apply the deviations this fork declares against installed third-party packages.
 *
 * Each entry is a versioned patch file plus a verification predicate, so an upstream release that changes the
 * patched code fails the build instead of silently producing a package with the wrong behaviour.
 */

import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Directory holding the patch files, next to this script's parent. */
const PATCH_DIRECTORY = fileURLToPath(new URL('../patches/', import.meta.url))

/**
 * @typedef {object} DependencyPatch
 * @property {string} name Installed package name.
 * @property {string} version Exact installed version the patch was written against.
 * @property {string} file Patch file inside `apps/desktop/patches`.
 * @property {string} reason Why the deviation exists; surfaced in failure messages.
 * @property {(source: string) => boolean} applied True when the installed source already carries the change.
 */

/** @type {readonly DependencyPatch[]} */
const PATCHES = [
  {
    name: '@deepseek-ai/libreoffice-kit',
    version: '0.2.3',
    file: 'libreoffice-kit+0.2.3+manifest-probe.patch',
    reason: 'The kit probes for its native engine by lstat-ing a directory, which inside an asar archive reports a '
      + 'stat for every path. Linux never publishes a native engine, so the probe lies, the kit reports an incomplete '
      + 'install and throws instead of falling back to WASM. Resolving the package manifest is the single correct test.',
    applied: source => source.includes('require.resolve(`${name}/package.json`)')
      && !source.includes('lstatSync(join(directory, name)'),
  },
]

/**
 * Resolve the source file a patch targets so both the check and the verification read the same path.
 * @param {string} packageDirectory Installed package directory.
 * @returns {string} Absolute path of the patched source file.
 */
function patchedSource(packageDirectory) {
  return join(packageDirectory, 'lib', 'index.js')
}

/**
 * Apply every declared patch to an assembled runtime tree.
 * @param {string} root Directory containing `node_modules`.
 * @returns {void}
 */
export function applyDependencyPatches(root) {
  for (const entry of PATCHES) {
    const packageDirectory = join(root, 'node_modules', entry.name)
    const manifest = join(packageDirectory, 'package.json')
    if (!existsSync(manifest)) throw new Error(`dependency patch ${entry.file}: ${entry.name} is not installed in ${root}`)
    const { version } = JSON.parse(readFileSync(manifest, 'utf8'))
    if (version !== entry.version) {
      throw new Error(`dependency patch ${entry.file} is pinned to ${entry.name}@${entry.version} but ${version} is installed; `
        + 'review the patch against the new release before building')
    }
    if (entry.applied(readFileSync(patchedSource(packageDirectory), 'utf8'))) continue
    const patchFile = join(PATCH_DIRECTORY, entry.file)
    if (!existsSync(patchFile)) throw new Error(`dependency patch ${entry.file} is missing from ${PATCH_DIRECTORY}`)
    const args = ['-p1', '--forward', '--batch', '-i', patchFile]
    try {
      execFileSync('patch', [...args, '--dry-run'], { cwd: packageDirectory, stdio: 'pipe' })
      execFileSync('patch', args, { cwd: packageDirectory, stdio: 'pipe' })
    } catch (error) {
      const detail = [error.stdout, error.stderr].filter(Boolean).join('\n').slice(-800)
      throw new Error(`dependency patch ${entry.file} no longer applies cleanly. ${entry.reason}${detail ? `\n${detail}` : ''}`, { cause: error })
    }
    if (!entry.applied(readFileSync(patchedSource(packageDirectory), 'utf8'))) {
      throw new Error(`dependency patch ${entry.file} applied but verification failed. ${entry.reason}`)
    }
  }
}
