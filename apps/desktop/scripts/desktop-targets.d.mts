/** Fixed identifier of one supported Desktop release target. */
export type DesktopTargetName = 'mac-arm64' | 'mac-x64' | 'win-x64' | 'linux-x64'

/**
 * One supported Desktop target and the traits its pipelines branch on.
 * The implementation in desktop-targets.mjs is authoritative; this declaration restates its shape.
 */
export interface DesktopTarget {
  readonly name: DesktopTargetName
  readonly platform: 'darwin' | 'win32' | 'linux'
  readonly arch: 'arm64' | 'x64'
  readonly updateDir: string
  readonly builderFlag: '--mac' | '--win' | '--linux'
  readonly builderArch: '--arm64' | '--x64'
  readonly executable: string
  readonly archive: 'zip' | 'exe' | 'tar.gz'
  readonly envFile: string
  readonly signing: 'none' | 'codesign+notary' | 'authenticode'
  readonly selfUpdate: boolean
  readonly installer: 'dmg' | 'exe' | 'tar.gz'
  readonly installerLabel: 'macos' | 'windows' | 'linux'
  readonly metadataSuffix: '-mac' | '' | '-linux'
}

/** Every supported target, keyed by name. */
export const DESKTOP_TARGETS: Readonly<Record<DesktopTargetName, DesktopTarget>>

/** Supported target names, in declaration order. */
export const DESKTOP_TARGET_NAMES: readonly DesktopTargetName[]

/**
 * Return a target record by name.
 * @param name Candidate target name.
 * @returns Matching record, or undefined when the name is not supported.
 */
export function findDesktopTarget(name: string): DesktopTarget | undefined

/**
 * Return a target record by name, rejecting names no pipeline may build or publish.
 * @param name Candidate target name.
 * @returns Matching target record.
 */
export function desktopTarget(name: string): DesktopTarget

/**
 * Name the target that prepares a platform and architecture, without asserting that it exists.
 * @param platform Node.js platform, including the `win` alias packaging environments may use.
 * @param arch Node.js architecture.
 * @returns Candidate target name.
 */
export function desktopTargetName(platform: string, arch: string): string

/**
 * Return the target whose payload runs on a platform, regardless of architecture.
 * @param platform Node.js platform.
 * @returns Matching record, or undefined when the platform is not supported.
 */
export function findDesktopTargetForPlatform(platform: NodeJS.Platform): DesktopTarget | undefined
