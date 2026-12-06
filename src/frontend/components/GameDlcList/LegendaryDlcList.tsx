import { useContext, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { GameInfo, InstallProgress } from 'common/types'
import { DLCInfo } from 'common/types/legendary'
import DLCList, { DLCListItem } from 'frontend/components/UI/DLCList'
import UninstallModal from 'frontend/components/UI/UninstallModal'
import { install } from 'frontend/helpers/library'
import ContextProvider from 'frontend/state/ContextProvider'
import { useInstallProgress } from 'frontend/state/InstallProgress'
import { useDlcRows } from './useDlcRows'

interface Props {
  title: string
  dlcs: DLCInfo[]
  gameInfo: GameInfo
  // Called before leaving the view
  onClose?: () => void
}

const emptyProgress: InstallProgress = {
  bytes: 0,
  eta: '00:00:00',
  percent: 0
}

const LegendaryDlcList = ({ title, dlcs, gameInfo, onClose }: Props) => {
  const { t } = useTranslation('gamepage')
  const { libraryStatus, showDialogModal } = useContext(ContextProvider)
  const [uninstallTarget, setUninstallTarget] = useState<string | null>(null)
  const progress = useInstallProgress((state) =>
    dlcs.map(({ app_name }) => state[`${app_name}_legendary`])
  )
  const { platform, install_path } = gameInfo.install
  const { rows, details } = useDlcRows('legendary', dlcs, {
    platform: platform ?? 'Windows'
  })

  const isInstalling = (appName: string) =>
    libraryStatus.some(
      (app) => app.appName === appName && app.status === 'installing'
    )

  const items: DLCListItem[] = rows.map((row) => {
    const info = details[row.id]?.info
    const installing = isInstalling(row.id)
    return {
      ...row,
      checked: Boolean(info?.is_installed) || installing,
      disabled: !info || !gameInfo.is_installed,
      note: installing ? t('status.installing', 'Installing') : undefined
    }
  })

  const onToggle = ({ id }: DLCListItem) => {
    const dlcInfo = details[id]?.info
    if (!dlcInfo) return
    if (dlcInfo.is_installed) {
      setUninstallTarget(id)
      return
    }
    if (!platform || !install_path) return
    const index = dlcs.findIndex(({ app_name }) => app_name === id)
    onClose?.()
    void install({
      isInstalling: isInstalling(id),
      previousProgress: null,
      progress: progress[index] ?? emptyProgress,
      showDialogModal,
      t,
      installPath: install_path,
      gameInfo: dlcInfo,
      platformToInstall: platform
    })
  }

  return (
    <>
      {uninstallTarget && (
        <UninstallModal
          appName={uninstallTarget}
          runner="legendary"
          onClose={() => setUninstallTarget(null)}
          isDlc
        />
      )}
      <DLCList
        title={title}
        items={items}
        idPrefix="legendaryDlc"
        onToggle={onToggle}
        onStoreOpen={onClose}
      />
    </>
  )
}

export default LegendaryDlcList
