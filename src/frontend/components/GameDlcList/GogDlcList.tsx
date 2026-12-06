import { useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { GameInfo } from 'common/types'
import { DLCInfo, GogDlcMeta } from 'common/types/gog'
import DLCList, { DLCListItem } from 'frontend/components/UI/DLCList'
import ContextProvider from 'frontend/state/ContextProvider'

interface Props {
  dlcs: DLCInfo[]
  gameInfo: GameInfo
}

// Universal depot plus language depot
function downloadSize(dlc: DLCInfo, language?: string) {
  const universal = dlc.perLangSize?.['*']?.download_size ?? 0
  const localized = language
    ? (dlc.perLangSize?.[language]?.download_size ?? 0)
    : 0
  return universal + localized
}

const GogDlcList = ({ dlcs, gameInfo }: Props) => {
  const { t } = useTranslation('gamepage')
  const { t: tGlobal } = useTranslation()
  const { libraryStatus, showDialogModal } = useContext(ContextProvider)
  const [meta, setMeta] = useState<Record<string, GogDlcMeta>>({})

  useEffect(() => {
    let cancelled = false
    window.api
      .getGOGDlcMeta(dlcs.map(({ app_name }) => app_name))
      .then((result) => {
        if (!cancelled) setMeta(result)
      })
      .catch((error) =>
        window.api.logError(`Failed to load GOG DLC art: ${String(error)}`)
      )
    return () => {
      cancelled = true
    }
  }, [dlcs])

  const { install } = gameInfo
  const installedDlcs = install.installedDLCs ?? []
  // Game busy: updating, moving, etc.
  const busy = libraryStatus.some(
    (app) =>
      app.appName === gameInfo.app_name &&
      app.runner === 'gog' &&
      app.status !== 'done'
  )
  const canModify = gameInfo.is_installed && !busy

  const items: DLCListItem[] = dlcs.map((dlc) => ({
    id: dlc.app_name,
    title: dlc.title,
    checked: installedDlcs.includes(dlc.app_name),
    disabled: !canModify,
    size: downloadSize(dlc, install.language),
    imageUrl: meta[dlc.app_name]?.imageUrl || undefined,
    storeUrl: meta[dlc.app_name]?.storeUrl
  }))

  const applyChange = (dlcIds: string[]) =>
    window.api.updateGame({
      gameInfo,
      appName: gameInfo.app_name,
      runner: 'gog',
      installDlcs: dlcIds,
      installLanguage: install.language,
      branch: install.branch,
      build: install.pinnedVersion ? install.buildId : undefined
    })

  const onToggle = ({ id, title, checked }: DLCListItem) => {
    if (!canModify) return
    const next = checked
      ? installedDlcs.filter((dlcId) => dlcId !== id)
      : [...installedDlcs, id]
    showDialogModal({
      title,
      message: checked
        ? t('dlc.confirmRemove', 'Remove "{{title}}" from this game?', {
            title
          })
        : t('dlc.confirmAdd', 'Download and add "{{title}}" to this game?', {
            title
          }),
      buttons: [
        { text: tGlobal('box.yes'), onClick: () => void applyChange(next) },
        { text: tGlobal('box.no'), onClick: () => null }
      ]
    })
  }

  return <DLCList items={items} idPrefix="gogDlc" onToggle={onToggle} />
}

export default GogDlcList
