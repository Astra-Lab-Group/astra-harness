/** The single source of truth for Desktop release targets and the traits each pipeline branches on. */

/**
 * One supported Desktop target: everything the packaging, upload and update pipelines need to know
 * about the platform and architecture it prepares. Consumers read these fields instead of restating
 * which platforms exist or assuming that a payload is either macOS or Windows.
 * @typedef {object} DesktopTarget
 * @property {string} name Fixed identifier used by package scripts, artifact names and feed directories.
 * @property {'darwin' | 'win32' | 'linux'} platform Node.js platform of the payload this target prepares.
 * @property {'arm64' | 'x64'} arch Node.js architecture of that payload.
 * @property {string} updateDir Directory holding this target's update-feed objects.
 * @property {'--mac' | '--win' | '--linux'} builderFlag electron-builder platform selector.
 * @property {'--arm64' | '--x64'} builderArch electron-builder architecture selector.
 * @property {string} executable Packaged Electron executable, relative to the extracted distribution.
 * @property {'zip' | 'exe' | 'tar.gz'} archive Extension of the update payload electron-builder publishes.
 * @property {string} envFile Dotenv file holding this target's release settings.
 * @property {'none' | 'codesign+notary' | 'authenticode'} signing Signing scheme a qualified release requires.
 * @property {boolean} selfUpdate Whether releases replace a fixed installer offered on the download page.
 * @property {'dmg' | 'exe' | 'tar.gz'} installer Extension of that fixed installer download.
 * @property {'macos' | 'windows' | 'linux'} installerLabel Platform label of the fixed installer filename.
 * @property {'-mac' | '' | '-linux'} metadataSuffix Electron-builder channel metadata suffix for the platform.
 */

/**
 * Every supported target, keyed by name. Add or change a platform and architecture here only:
 * packaging selectors, update directories, artifact names, environment files, signing and
 * self-update behaviour are all derived from these records.
 * Windows publishes its signed installer as the update payload, so its archive extension is `exe`;
 * macOS publishes a `zip` and Linux a `tar.gz` beside the installer.
 * @type {Readonly<Record<string, DesktopTarget>>}
 */
export const DESKTOP_TARGETS = {
  'mac-arm64': {
    name: 'mac-arm64',
    platform: 'darwin',
    arch: 'arm64',
    updateDir: 'mac-arm64',
    builderFlag: '--mac',
    builderArch: '--arm64',
    executable: 'Electron.app/Contents/MacOS/Electron',
    archive: 'zip',
    envFile: '.env.macos',
    signing: 'codesign+notary',
    selfUpdate: true,
    installer: 'dmg',
    installerLabel: 'macos',
    metadataSuffix: '-mac',
  },
  'mac-x64': {
    name: 'mac-x64',
    platform: 'darwin',
    arch: 'x64',
    updateDir: 'mac-x64',
    builderFlag: '--mac',
    builderArch: '--x64',
    executable: 'Electron.app/Contents/MacOS/Electron',
    archive: 'zip',
    envFile: '.env.macos',
    signing: 'codesign+notary',
    selfUpdate: true,
    installer: 'dmg',
    installerLabel: 'macos',
    metadataSuffix: '-mac',
  },
  'win-x64': {
    name: 'win-x64',
    platform: 'win32',
    arch: 'x64',
    updateDir: 'win-x64',
    builderFlag: '--win',
    builderArch: '--x64',
    executable: 'electron.exe',
    archive: 'exe',
    envFile: '.env.windows',
    signing: 'authenticode',
    selfUpdate: true,
    installer: 'exe',
    installerLabel: 'windows',
    metadataSuffix: '',
  },
  'linux-x64': {
    name: 'linux-x64',
    platform: 'linux',
    arch: 'x64',
    updateDir: 'linux-x64',
    builderFlag: '--linux',
    builderArch: '--x64',
    executable: 'electron',
    archive: 'tar.gz',
    envFile: '.env.linux',
    signing: 'none',
    selfUpdate: false,
    installer: 'tar.gz',
    installerLabel: 'linux',
    metadataSuffix: '-linux',
  },
}

/** Supported target names, in declaration order. */
export const DESKTOP_TARGET_NAMES = Object.freeze(Object.keys(DESKTOP_TARGETS))

/** electron-builder platform prefixes. Packaging environments may also pass `win` for `win32`. */
const PLATFORM_OS = /** @type {const} */ ({ darwin: 'mac', win32: 'win', win: 'win', linux: 'linux' })

/**
 * Return a target record by name.
 * @param {string} name Candidate target name.
 * @returns {typeof DESKTOP_TARGETS[keyof typeof DESKTOP_TARGETS] | undefined} Matching record, or undefined when the name is not supported.
 */
export function findDesktopTarget(name) {
  return Object.hasOwn(DESKTOP_TARGETS, name)
    ? DESKTOP_TARGETS[/** @type {keyof typeof DESKTOP_TARGETS} */ (name)]
    : undefined
}

/**
 * Return a target record by name, rejecting names no pipeline may build or publish.
 * @param {string} name Candidate target name.
 * @returns {typeof DESKTOP_TARGETS[keyof typeof DESKTOP_TARGETS]} Matching target record.
 */
export function desktopTarget(name) {
  const descriptor = findDesktopTarget(name)
  if (descriptor === undefined) {
    throw new Error(`desktop targets: unsupported target ${String(name)}; expected ${DESKTOP_TARGET_NAMES.join(', ')}`)
  }
  return descriptor
}

/**
 * Name the target that prepares a platform and architecture, without asserting that it exists.
 * @param {string} platform Node.js platform, including the `win` alias packaging environments may use.
 * @param {string} arch Node.js architecture.
 * @returns {string} Candidate target name.
 */
export function desktopTargetName(platform, arch) {
  const os = Object.hasOwn(PLATFORM_OS, platform) ? PLATFORM_OS[/** @type {keyof typeof PLATFORM_OS} */ (platform)] : platform
  return `${os}-${arch}`
}

/**
 * Return the target whose payload runs on a platform, regardless of architecture.
 * @param {string} platform Node.js platform.
 * @returns {typeof DESKTOP_TARGETS[keyof typeof DESKTOP_TARGETS] | undefined} Matching record, or undefined when the platform is not supported.
 */
export function findDesktopTargetForPlatform(platform) {
  return Object.values(DESKTOP_TARGETS).find(target => target.platform === platform)
}
