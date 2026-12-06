import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { GameInfo } from 'common/types'
import { DLCInfo, GogDlcCatalogEntry } from 'common/types/gog'
import DLCList, { DLCListItem } from 'frontend/components/UI/DLCList'
import ContextProvider from 'frontend/state/ContextProvider'
import { useDlcRows } from './useDlcRows'

interface Props {
  title: string
  dlcs: DLCInfo[]
  // Unowned ones link to the store
  catalog?: GogDlcCatalogEntry[]
  gameInfo: GameInfo
  onClose?: () => void
}

const GogDlcList = ({
  title,
  dlcs,
  catalog = [],
  gameInfo,
  onClose
}: Props) => {
  const { t } = useTranslation('gamepage')
  const { t: tGlobal } = useTranslation()
  const { libraryStatus, showDialogModal } = useContext(ContextProvider)
  const { install } = gameInfo
  const { rows } = useDlcRows('gog', dlcs, { language: install.language })

  const installedDlcs = install.installedDLCs ?? []
  // Game busy: updating, moving, etc.
  const busy = libraryStatus.some(
    (app) =>
      app.appName === gameInfo.app_name &&
      app.runner === 'gog' &&
      app.status !== 'done'
  )
  const canModify = gameInfo.is_installed && !busy

  const ownedIds = new Set(rows.map(({ id }) => id))
  const unowned: DLCListItem[] = catalog
    .filter(({ app_name }) => !ownedIds.has(app_name))
    .map((dlc) => ({
      id: dlc.app_name,
      title: dlc.title,
      imageUrl: dlc.imageUrl || undefined,
      storeUrl: dlc.storeUrl,
      checked: false,
      disabled: true,
      notOwned: true,
      note: t('info.dlc.notBought', 'Not owned')
    }))

  const items: DLCListItem[] = [
    ...rows.map((row) => ({
      ...row,
      checked: installedDlcs.includes(row.id),
      disabled: !canModify
    })),
    ...unowned
  ]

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

  const onToggle = ({
    id,
    title: dlcTitle,
    checked,
    notOwned
  }: DLCListItem) => {
    if (!canModify || notOwned) return
    const next = checked
      ? installedDlcs.filter((dlcId) => dlcId !== id)
      : [...installedDlcs, id]
    showDialogModal({
      title: dlcTitle,
      message: checked
        ? t('dlc.confirmRemove', 'Remove "{{title}}" from this game?', {
            title: dlcTitle
          })
        : t('dlc.confirmAdd', 'Download and add "{{title}}" to this game?', {
            title: dlcTitle
          }),
      buttons: [
        { text: tGlobal('box.yes'), onClick: () => void applyChange(next) },
        { text: tGlobal('box.no'), onClick: () => null }
      ]
    })
  }

  return (
    <DLCList
      title={title}
      items={items}
      idPrefix="gogDlc"
      onToggle={onToggle}
      onStoreOpen={onClose}
    />
  )
}

export default GogDlcList
