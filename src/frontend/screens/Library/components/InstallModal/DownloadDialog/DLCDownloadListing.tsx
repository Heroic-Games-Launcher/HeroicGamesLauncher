import React from 'react'
import { useTranslation } from 'react-i18next'
import SettingsCard from 'frontend/components/UI/SettingsCard'
import DLCList, { DLCListItem } from 'frontend/components/UI/DLCList'
import { DLCInfo as LegendaryDLCInfo } from 'common/types/legendary'
import { DLCInfo as GOGDLCInfo } from 'common/types/gog'

interface Props {
  DLCList: Array<GOGDLCInfo | LegendaryDLCInfo>
  dlcsToInstall: string[]
  setDlcsToInstall: (dlcs: string[]) => void
  installLanguage?: string
}

// GOG lists sizes per language
function dlcDownloadSize(
  dlc: GOGDLCInfo | LegendaryDLCInfo,
  installLanguage?: string
): number | undefined {
  if (!('perLangSize' in dlc) || !dlc.perLangSize) {
    return undefined
  }
  const universal = dlc.perLangSize['*']?.download_size ?? 0
  const language = installLanguage
    ? (dlc.perLangSize[installLanguage]?.download_size ?? 0)
    : 0
  return universal + language
}

const DLCDownloadListing: React.FC<Props> = ({
  DLCList: dlcs,
  setDlcsToInstall,
  dlcsToInstall,
  installLanguage
}) => {
  const { t } = useTranslation()

  if (!dlcs) {
    return null
  }

  const items: DLCListItem[] = dlcs.map((dlc) => ({
    id: dlc.app_name,
    title: dlc.title,
    checked: dlcsToInstall.includes(dlc.app_name),
    size: dlcDownloadSize(dlc, installLanguage)
  }))

  const handleDlcToggle = ({ id }: DLCListItem) => {
    setDlcsToInstall(
      dlcsToInstall.includes(id)
        ? dlcsToInstall.filter((appName) => appName !== id)
        : [...dlcsToInstall, id]
    )
  }

  return (
    <SettingsCard title={t('install.dlc.title', 'Select to install')}>
      <DLCList
        items={items}
        idPrefix="dlcSelector"
        onToggle={handleDlcToggle}
        onToggleAll={setDlcsToInstall}
        toggleAllDescription={t(
          'install.dlc.selectAllDescription',
          'Install every DLC available for this game.'
        )}
      />
    </SettingsCard>
  )
}

export default DLCDownloadListing
