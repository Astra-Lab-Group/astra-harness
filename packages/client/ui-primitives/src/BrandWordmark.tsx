import type { IconProps } from './icons/props.ts'

/** Display options for the official brand wordmark. */
export interface BrandWordmarkProps extends IconProps {
  /** Whether to include the leading star mark; defaults to true. */
  includeMark?: boolean | undefined
}

/**
 * Render the full brand wordmark (star mark plus the name).
 * @param props.size - height in px (default 24; width follows the selected artwork).
 * @param props.className - extra class for layout placement.
 * @param props.includeMark - whether to include the leading star mark.
 * @returns the wordmark svg (aria-hidden decorative brand art).
 */
export function BrandWordmark({ size = 24, className, includeMark = true }: BrandWordmarkProps) {
  const width = includeMark ? 182 : 156
  return (
    <svg
      width={(size * width) / 24}
      height={size}
      className={className}
      viewBox={includeMark ? '0 0 182 24' : '0 0 156 24'}
      fill="none"
      aria-hidden="true"
    >
      {includeMark && <path d="M12 0.5C12.75 8.84 14.75 11.14 22 12C14.75 12.86 12.75 15.16 12 23.5C11.25 15.16 9.25 12.86 2 12C9.25 11.14 11.25 8.84 12 0.5Z" fill="currentColor" />}
      <text
        x={includeMark ? 30 : 0}
        y="17.5"
        fill="currentColor"
        fontFamily="'Astra Harness Sans', Montserrat, system-ui, sans-serif"
        fontSize="16"
        fontWeight="500"
        letterSpacing="0.4"
      >
        Astra Harness
      </text>
    </svg>
  )
}
