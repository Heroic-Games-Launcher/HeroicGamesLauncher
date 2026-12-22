import React, { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { HardDrive, Plus } from 'lucide-react'

import useGlobalState from 'frontend/state/GlobalStateV2'
import { Button, Icon, SettingsCard } from 'frontend/components/UI'
import LibrarySelector from 'frontend/components/UI/LibrarySelector'
import LibraryCreationDialog from 'frontend/components/UI/LibrarySelector/LibraryCreationDialog'

import LibraryActions from './LibraryActions'
import LibraryInfo from './LibraryInfo'

export default React.memo(function Libraries() {
  const { t } = useTranslation()
  const { libraries } = useGlobalState.keys('libraries')
  const [selectedLibraryIndex, setSelectedLibraryIndex] = useState(0)
  const [showCreationDialog, setShowCreationDialog] = useState(false)

  const selectedLibrary = useMemo(
    () => Object.entries(libraries).at(selectedLibraryIndex),
    [libraries, selectedLibraryIndex]
  )

  return (
    <div className="settingsSections">
      <SettingsCard
        glyph={HardDrive}
        title={t('settings.navbar.libraries', 'Libraries')}
        description={t(
          'settings.libraries.description',
          'Folders Heroic keeps games in. A library on an external drive can be added to another Heroic install.'
        )}
        actions={
          <Button
            variant="secondary"
            size="sm"
            icon={<Icon glyph={Plus} size="md" />}
            onClick={() => setShowCreationDialog(true)}
          >
            {t('settings.libraries.addButton', 'Add library')}
          </Button>
        }
      >
        <LibrarySelector
          selectedLibraryIndex={selectedLibraryIndex}
          setSelectedLibraryIndex={setSelectedLibraryIndex}
        />
      </SettingsCard>

      {selectedLibrary && (
        <SettingsCard
          title={
            selectedLibrary[1] ? selectedLibrary[1].name : selectedLibrary[0]
          }
          description={selectedLibrary[0]}
          actions={
            <LibraryActions
              path={selectedLibrary[0]}
              info={selectedLibrary[1]}
              resetLibrarySelector={() => setSelectedLibraryIndex(0)}
            />
          }
        >
          <LibraryInfo info={selectedLibrary[1]} />
        </SettingsCard>
      )}

      <LibraryCreationDialog
        closed={!showCreationDialog}
        close={() => setShowCreationDialog(false)}
      />
    </div>
  )
})
