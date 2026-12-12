import React, { ReactNode } from 'react'
import classNames from 'classnames'

interface ModalHeaderProps {
  children: ReactNode
  className?: string
  meta?: ReactNode
}

export const ModalHeader: React.FC<ModalHeaderProps> = ({
  children,
  className,
  meta
}) => (
  <header className={classNames('Modal__header', className)}>
    <h2 className="Modal__title">{children}</h2>
    {meta && <div className="Modal__meta">{meta}</div>}
  </header>
)
