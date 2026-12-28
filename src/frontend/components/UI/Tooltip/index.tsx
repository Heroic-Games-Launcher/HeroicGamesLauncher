import { ReactElement, ReactNode } from 'react'
import { Tooltip as MuiTooltip } from '@mui/material'
import './index.css'

type TooltipPlacement = 'top' | 'bottom' | 'left' | 'right'

const TOOLTIP_CLASSES = { tooltip: 'Tooltip__popper' }

interface TooltipProps {
  content: ReactNode
  children: ReactElement
  placement?: TooltipPlacement
  asChild?: boolean
  skipTooltip?: boolean
}

export default function Tooltip({
  content,
  children,
  placement = 'top',
  asChild = false,
  skipTooltip = false
}: TooltipProps) {
  const renderedChild = asChild ? (
    children
  ) : (
    <span className="Tooltip__anchor">{children}</span>
  )
  if (skipTooltip) {
    return renderedChild
  }
  return (
    <MuiTooltip
      title={<span className="Tooltip__content">{content}</span>}
      arrow
      placement={placement}
      enterTouchDelay={0}
      leaveTouchDelay={6000}
      classes={TOOLTIP_CLASSES}
    >
      {renderedChild}
    </MuiTooltip>
  )
}
