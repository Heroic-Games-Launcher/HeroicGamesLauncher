import React from 'react'
import { useTranslation } from 'react-i18next'
import SettingsCard from '../SettingsCard'
import ToggleSwitch from '../ToggleSwitch'
import DLC from './DLC'
import { getDlcMasterState, toggleAllDlcs } from './selection'
import type { DLCListItem } from './types'
import './index.scss'

export type { DLCListItem } from './types'

interface Props {
  // Card heading
  title: string
  items: DLCListItem[]
  onToggle: (item: DLCListItem) => void
  // Shows the "all DLCs" master toggle
  onToggleAll?: (ids: string[]) => void
  toggleAllTitle?: string
  toggleAllDescription?: string
  idPrefix?: string
  // Close the host modal first
  onStoreOpen?: () => void
}

const DLCList = ({
  title,
  items,
  onToggle,
  onToggleAll,
  toggleAllTitle,
  toggleAllDescription,
  idPrefix = 'dlc',
  onStoreOpen
}: Props) => {
  const { t } = useTranslation()

  if (items.length === 0) {
    return (
      <SettingsCard title={title}>
        <div className="DLCList__empty">
          {t('dlc.noDlcFound', 'No DLCs found')}
        </div>
      </SettingsCard>
    )
  }

  // Image column only when art exists
  const showImages = items.some((item) => item.imageUrl)

  const toggleableIds = items
    .filter((item) => !item.disabled && !item.notOwned)
    .map((item) => item.id)
  const checkedIds = items.filter((item) => item.checked).map((item) => item.id)
  const masterState = getDlcMasterState(checkedIds, toggleableIds)

  return (
    <SettingsCard title={title}>
      <div className="DLCList">
        {onToggleAll && toggleableIds.length > 0 && (
          <div className="DLCList__master">
            <ToggleSwitch
              htmlId={`${idPrefix}--all`}
              value={masterState === 'all'}
              indeterminate={masterState === 'partial'}
              handleChange={() =>
                onToggleAll(toggleAllDlcs(masterState, toggleableIds))
              }
              title={toggleAllTitle ?? t('dlc.installDlcs', 'Install all DLCs')}
              description={toggleAllDescription}
            />
          </div>
        )}
        <ul
          className="DLCList__items"
          data-nested={onToggleAll ? 'true' : undefined}
        >
          {items.map((item) => (
            <DLC
              key={item.id}
              item={item}
              htmlId={`${idPrefix}-${item.id}`}
              showImage={showImages}
              onToggle={onToggle}
              onStoreOpen={onStoreOpen}
            />
          ))}
        </ul>
      </div>
    </SettingsCard>
  )
}

export default React.memo(DLCList)
