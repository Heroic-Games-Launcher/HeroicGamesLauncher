import { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import classNames from 'classnames'
import Icon from '../Icon'
import './index.css'

type BadgeVariant =
  | 'neutral'
  | 'strong'
  | 'accent'
  | 'info'
  | 'success'
  | 'warning'
  | 'error'
  | 'brand'
  | 'gradient'

interface BadgeProps {
  children: ReactNode
  variant?: BadgeVariant
  glyph?: LucideIcon
  title?: string
  /** Accessible label for badges whose title carries extra meaning. */
  ariaLabel?: string
  className?: string
  onOverlay?: boolean
}

export default function Badge({
  children,
  variant = 'neutral',
  glyph,
  title,
  ariaLabel,
  className,
  onOverlay = false
}: BadgeProps) {
  return (
    <span
      className={classNames(
        'Badge',
        `Badge--${variant}`,
        { 'Badge--onOverlay': onOverlay },
        className
      )}
      title={title}
      role={ariaLabel ? 'img' : undefined}
      aria-label={ariaLabel}
    >
      {glyph && <Icon glyph={glyph} size="xs" />}
      {children}
    </span>
  )
}
