/* SPDX-License-Identifier: GPL-3.0-only
 * Licensing grant applied 2026-12-21 by owner approval.
 */
type BrandMarkProps = {
  className?: string
  title?: string
}

export default function BrandMark({ className = 'size-8', title }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 40 40"
      className={className}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
    >
      {title && <title>{title}</title>}
      <path
        d="M8.5 28V13.5c0-2.3 2.8-3.3 4.3-1.6l12.6 14.2c1.7 1.9 4.8.7 4.8-1.8V10"
        fill="none"
        stroke="currentColor"
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M30.2 26.3v5.2l-4.8-3.1"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <circle cx="9" cy="33.2" r="2.3" fill="currentColor" />
    </svg>
  )
}
