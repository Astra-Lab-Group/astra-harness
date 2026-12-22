/** Resolve target-owned Desktop outputs and shared package caches. */

import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
import { DESKTOP_TARGETS, desktopTargetName, findDesktopTarget } from './desktop-targets.mjs'

const APP_ROOT = resolve(import.meta.dirname, '..')
const BUILD_ROOT = join(APP_ROOT, '.desktop-build')

/**
 * Resolve the fixed build target selected by a packaging environment.
 * @param {NodeJS.ProcessEnv} env - Packaging environment.
 * @param {NodeJS.Platform} hostPlatform - Build-host platform used when no target override exists.
 * @param {string} hostArch - Build-host architecture used when no target override exists.
 * @returns {import('./desktop-targets.mjs').DesktopTargetName} Supported Desktop target name.
 */
export function resolveDesktopBuildTarget(
  env = process.env,
  hostPlatform = process.platform,
  hostArch = process.arch,
) {
  const platform = env.DSH_DESKTOP_TARGET_PLATFORM ?? env.npm_config_platform ?? hostPlatform
  const arch = env.DSH_DESKTOP_TARGET_ARCH ?? env.npm_config_arch
    ?? (platform === 'win32' || platform === 'win' ? 'x64' : hostArch)
  const target = desktopTargetName(platform, arch)
  if (!Object.hasOwn(DESKTOP_TARGETS, target)) {
    throw new Error(`desktop build paths: unsupported target ${target}`)
  }
  return /** @type {import('./desktop-targets.mjs').DesktopTargetName} */ (target)
}

/**
 * Return the target record for a name, rejecting names this pipeline does not build.
 * @param {string} target - Candidate Desktop target name.
 * @returns {import('./desktop-targets.mjs').DesktopTarget} Matching target record.
 */
function supportedTarget(target) {
  const descriptor = findDesktopTarget(target)
  if (descriptor === undefined) {
    throw new Error(`desktop build paths: unsupported target ${String(target)}`)
  }
  return descriptor
}

/**
 * Cache root for prepared archives and the pnpm store.
 * Lives outside the work tree on purpose: a fresh clone must find the same downloads, otherwise
 * every working copy re-fetches the runtime archives. DSH_DESKTOP_PACKAGE_CACHE_DIR still wins.
 * @param {NodeJS.ProcessEnv} environment - Packaging environment.
 * @returns {string} Absolute default cache directory.
 */
function defaultPackageCacheRoot(environment) {
  const xdg = environment.XDG_CACHE_HOME?.trim()
  const base = xdg !== undefined && xdg !== '' && isAbsolute(xdg) ? xdg : join(homedir(), '.cache')
  return join(base, 'dsh-desktop-build')
}

/**
 * Return the mutable preparation and artifact directories owned by one release target.
 * @param {import('./desktop-targets.mjs').DesktopTargetName} target - Supported Desktop target name.
 * @param {NodeJS.ProcessEnv} environment - Packaging environment with an optional absolute cache directory.
 * @returns {{ root: string, artifacts: string, unsignedArtifacts: string, unnotarizedArtifacts: string, runtime: string, packageSet: string, dsh: string, dshPnpm: string, electron: string, packedDsh: string, packedVendor: string, packedLandlock: string, downloads: string, pnpmStore: string }} Target paths plus shared download and package caches.
 */
export function desktopTargetBuildPaths(target, environment = process.env) {
  supportedTarget(target)
  const cacheRoot = environment.DSH_DESKTOP_PACKAGE_CACHE_DIR ?? defaultPackageCacheRoot(environment)
  if (!cacheRoot.trim() || !isAbsolute(cacheRoot) || cacheRoot.includes('\0')) {
    throw new Error('desktop package: DSH_DESKTOP_PACKAGE_CACHE_DIR must be a nonempty absolute directory')
  }
  const root = join(BUILD_ROOT, 'targets', target)
  const packed = join(root, 'packed')
  return {
    root,
    artifacts: join(root, 'artifacts'),
    unsignedArtifacts: join(root, 'unsigned-artifacts'),
    unnotarizedArtifacts: join(root, 'unnotarized-artifacts'),
    runtime: join(root, 'runtime'),
    packageSet: join(root, 'package-set'),
    dsh: join(root, 'dsh'),
    dshPnpm: join(root, 'dsh-pnpm'),
    electron: join(root, 'electron'),
    packedDsh: join(packed, 'dsh'),
    packedVendor: join(packed, 'vendor'),
    packedLandlock: join(packed, 'landlock'),
    downloads: join(cacheRoot, 'downloads'),
    pnpmStore: join(cacheRoot, 'pnpm-store'),
  }
}

/**
 * Return the platform and architecture of the payload one release target prepares.
 * The build target fixes Windows to x64, so this can differ from the build host on an arm64 Windows machine.
 * @param {import('./desktop-targets.mjs').DesktopTargetName} target - Supported Desktop target name.
 * @returns {{ platform: 'darwin' | 'win32' | 'linux', arch: 'arm64' | 'x64' }} Platform and architecture of the prepared payload.
 */
export function desktopTargetPlatform(target) {
  const { platform, arch } = supportedTarget(target)
  return { platform, arch }
}

/**
 * Resolve the paths owned by the target selected in a packaging environment.
 * @param {NodeJS.ProcessEnv} env - Packaging environment.
 * @param {NodeJS.Platform} hostPlatform - Build-host platform used when no target override exists.
 * @param {string} hostArch - Build-host architecture used when no target override exists.
 * @returns {ReturnType<typeof desktopTargetBuildPaths>} Selected target paths.
 */
export function resolveDesktopTargetBuildPaths(
  env = process.env,
  hostPlatform = process.platform,
  hostArch = process.arch,
) {
  return desktopTargetBuildPaths(resolveDesktopBuildTarget(env, hostPlatform, hostArch), env)
}

/**
 * Resolve the primary-runtime directory an unpackaged development launch uses.
 * The build target fixes Windows to x64, so the shell cannot derive this directory from
 * the architecture of the process that launched it.
 * @param {NodeJS.ProcessEnv} env - Packaging environment.
 * @param {NodeJS.Platform} hostPlatform - Build-host platform used when no target override exists.
 * @param {string} hostArch - Build-host architecture used when no target override exists.
 * @returns {string} Primary-runtime directory prepared for the selected target.
 */
export function developmentRuntimeDirectory(
  env = process.env,
  hostPlatform = process.platform,
  hostArch = process.arch,
) {
  return join(resolveDesktopTargetBuildPaths(env, hostPlatform, hostArch).runtime, 'primary-runtime')
}

/**
 * Select the output directory and filename suffix for one packaging mode.
 * @param {{ artifacts: string, unsignedArtifacts: string, unnotarizedArtifacts: string }} paths Target artifact directories.
 * @param {{ unsigned: boolean, skipNotarization: boolean }} mode Validated packaging mode.
 * @returns {{ directory: string, suffix: string }} Matching artifact destination and filename marker.
 */
export function desktopArtifactOutput(paths, mode) {
  if (mode.unsigned) return { directory: paths.unsignedArtifacts, suffix: '-unsigned' }
  if (mode.skipNotarization) return { directory: paths.unnotarizedArtifacts, suffix: '-unnotarized' }
  return { directory: paths.artifacts, suffix: '' }
}
