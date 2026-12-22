/** Validate the assembled application, including native Office conversion outside ASAR. */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { desktopArtifactOutput, resolveDesktopBuildTarget, resolveDesktopTargetBuildPaths } from './desktop-build-paths.mjs'
import { readDesktopRuntime, verifyDesktopRuntime } from '../src/runtime-tree.ts'
import { verifyWindowsCode } from './windows-runtime-signature.mjs'
import { smokePreparedRuntime } from './smoke-prepared-runtime.ts'
import { resolveDesktopPackageTarget } from './package-target.ts'

const paths = resolveDesktopTargetBuildPaths()
const { values } = parseArgs({ options: { unsigned: { type: 'boolean', default: false }, 'skip-notarization': { type: 'boolean', default: false } }, allowPositionals: false })
const target = resolveDesktopBuildTarget()
const platform = target.startsWith('win') ? 'win32' : target.startsWith('linux') ? 'linux' : 'darwin'
const windows = platform === 'win32'
const linux = platform === 'linux'
const artifacts = desktopArtifactOutput(paths, { unsigned: values.unsigned, skipNotarization: values['skip-notarization'] }).directory
const application = windows ? join(artifacts, 'win-unpacked')
  : linux ? join(artifacts, 'linux-unpacked')
    : join(artifacts, target === 'mac-arm64' ? 'mac-arm64' : 'mac', 'Astra Harness.app', 'Contents')
const resources = join(application, windows || linux ? 'resources' : 'Resources')
const executable = windows ? join(application, 'Astra Harness.exe')
  : linux ? linuxLauncher(application)
    : join(application, 'MacOS', 'Astra Harness')

/**
 * The packaged launcher is named after the product, which packaging decides — not this script. Identify it by
 * content: the ELF entry that is not a bundled helper, library or data file.
 * @param directory Unpacked Linux application directory.
 * @returns Absolute path of the launcher executable.
 */
function linuxLauncher(directory: string): string {
  const helpers = new Set(['chrome-sandbox', 'chrome_crashpad_handler', 'chrome_crashpad_handler.bak'])
  for (const name of readdirSync(directory)) {
    if (helpers.has(name) || name.startsWith('lib') || /\.(so(\.\d+)*|pak|json|dat|bin|desktop|png|svg|txt|md)$/u.test(name)) continue
    const candidate = join(directory, name)
    const stat = statSync(candidate, { throwIfNoEntry: false })
    if (stat === undefined || !stat.isFile()) continue
    const head = readFileSync(candidate).subarray(0, 4)
    if (head[0] === 0x7f && head[1] === 0x45 && head[2] === 0x4c && head[3] === 0x46) return candidate
  }
  throw new Error(`desktop smoke: no ELF launcher found in ${directory}`)
}
const descriptor = await verifyDesktopRuntime(paths.dsh, readDesktopRuntime(paths.dsh).release.version,
  resolveDesktopPackageTarget(target))
if (windows && !values.unsigned) await verifyWindowsCode(application)
await smokePreparedRuntime(join(resources, 'app.asar', 'dsh'), executable, join(resources, 'runtime'), descriptor)
