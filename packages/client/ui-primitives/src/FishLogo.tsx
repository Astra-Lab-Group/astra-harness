import type { IconProps } from './icons/props.ts'

/** Native viewBox of {@link FISH_LOGO_PATH} (width and height in user units). */
export const FISH_LOGO_VIEWBOX = { width: 24, height: 24 }

/**
 * The four-pointed star silhouette path data, exported for consumers that
 * compose their own svg (entrance effects, masks) around the same geometry.
 */
export const FISH_LOGO_PATH = 'M12 0.5C12.75 8.84 14.75 11.14 22 12C14.75 12.86 12.75 15.16 12 23.5C11.25 15.16 9.25 12.86 2 12C9.25 11.14 11.25 8.84 12 0.5Z'

/**
 * Render the official brand mark (four-pointed star).
 * @param props.size - height in px (default 24; width follows the artwork aspect ratio).
 * @param props.className - extra class for layout placement.
 * @returns the brand mark svg (aria-hidden decorative brand art).
 */
export function FishLogo({ size = 24, className }: IconProps) {
  return (
    <svg
      width={(size * FISH_LOGO_VIEWBOX.width) / FISH_LOGO_VIEWBOX.height}
      height={size}
      className={className}
      viewBox={`0 0 ${FISH_LOGO_VIEWBOX.width} ${FISH_LOGO_VIEWBOX.height}`}
      fill="none"
      aria-hidden="true"
    >
      <path d={FISH_LOGO_PATH} fill="currentColor" />
    </svg>
  )
}
