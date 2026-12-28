import React, { useState } from 'react'
import { MenuItem } from '@mui/material'
import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import useGlobalState from 'frontend/state/GlobalStateV2'
import { Icon, SelectField } from 'frontend/components/UI'

import LibrarySelectorItem from './LibrarySelectorItem'
import LibraryCreationDialog from './LibraryCreationDialog'

import './index.css'

interface Props {
  selectedLibraryIndex: number
  setSelectedLibraryIndex: (index: number) => void
  showAddOption?: boolean
}

export default React.memo(function LibrarySelector({
  selectedLibraryIndex,
  setSelectedLibraryIndex,
  showAddOption
}: Props) {
  const { t } = useTranslation()
  const { libraries } = useGlobalState.keys('libraries')
  const [showLibraryCreationDialog, setShowLibraryCreationDialog] =
    useState(false)
  const libraryEntries = Object.entries(libraries)

  return (
    <>
      <SelectField
        htmlId="library-selector"
        ariaLabel={t('settings.libraries.selectorLabel', 'Library')}
        extraClass="LibrarySelector"
        value={String(selectedLibraryIndex)}
        onChange={(e) => {
          const index = Number(e.target.value)
          if (index < libraryEntries.length) setSelectedLibraryIndex(index)
        }}
      >
        {libraryEntries.map(([path, info], i) => (
          <MenuItem key={path} value={String(i)}>
            <LibrarySelectorItem path={path} info={info} />
          </MenuItem>
        ))}
        {showAddOption && (
          <MenuItem
            value={String(libraryEntries.length)}
            onClick={() => setShowLibraryCreationDialog(true)}
          >
            <span className="LibrarySelectorItem">
              <Icon glyph={Plus} size="md" />
              {t('settings.libraries.createNew', 'New library...')}
            </span>
          </MenuItem>
        )}
      </SelectField>
      {showAddOption && (
        <LibraryCreationDialog
          closed={!showLibraryCreationDialog}
          close={() => setShowLibraryCreationDialog(false)}
          onUserCancel={() => setSelectedLibraryIndex(0)}
        />
      )}
    </>
  )
})
