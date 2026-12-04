import type { MouseEvent } from 'react'
import { ArrowLeft } from 'lucide-react'
import classNames from 'classnames'
import { NavLink } from 'react-router-dom'
import Icon from '../Icon'
import './index.css'

interface BackButtonProps {
  to: string
  label: string
  iconOnly?: boolean
  className?: string
  /** Router state for the target */
  state?: unknown
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void
}

export default function BackButton({
  to,
  label,
  iconOnly = false,
  className,
  state,
  onClick
}: BackButtonProps) {
  return (
    <NavLink
      to={to}
      state={state}
      onClick={onClick}
      title={label}
      aria-label={iconOnly ? label : undefined}
      className={classNames(
        'BackButton',
        { 'BackButton--iconOnly': iconOnly },
        className
      )}
    >
      <Icon glyph={ArrowLeft} size="md" />
      {!iconOnly && <span className="BackButton__label">{label}</span>}
    </NavLink>
  )
}
