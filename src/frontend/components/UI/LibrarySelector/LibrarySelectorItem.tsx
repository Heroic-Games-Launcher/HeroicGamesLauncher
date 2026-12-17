import React from 'react'
import { HardDrive, TriangleAlert, Usb } from 'lucide-react'

import Icon from 'frontend/components/UI/Icon'

import type { LibraryInfo } from 'backend/libraries/types'

interface Props {
  path: string
  info: LibraryInfo | false
}

export default React.memo(function LibrarySelectorItem({ path, info }: Props) {
  const glyph = !info
    ? TriangleAlert
    : info.type === 'removable'
      ? Usb
      : HardDrive

  return (
    <span className="LibrarySelectorItem">
      <Icon glyph={glyph} size="md" />
      <span className="LibrarySelectorItem__text">
        <span className="LibrarySelectorItem__name">
          {info ? info.name : path}
        </span>
        {info && <span className="LibrarySelectorItem__path">{path}</span>}
      </span>
    </span>
  )
})
