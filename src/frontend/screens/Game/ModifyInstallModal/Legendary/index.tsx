import { useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { GameInfo, InstallProgress } from 'common/types'
import { DLCInfo } from 'common/types/legendary'
import DLCList, { DLCListItem } from 'frontend/components/UI/DLCList'
import { ModalContent } from 'frontend/components/UI/Modal'
import UninstallModal from 'frontend/components/UI/UninstallModal'
import { getGameInfo, getInstallInfo } from 'frontend/helpers'
import { install } from 'frontend/helpers/library'
import ContextProvider from 'frontend/state/ContextProvider'
import { useInstallProgress } from 'frontend/state/InstallProgress'

interface LegendaryModifyInstallModalProps {
  dlcs: DLCInfo[]
  gameInfo: GameInfo
  onClose: () => void
}

interface DlcDetails {
  info: GameInfo | null
  size?: number
}

const emptyProgress: InstallProgress = {
  bytes: 0,
  eta: '00:00:00',
  percent: 0
}

export default function LegendaryModifyInstallModal({
  dlcs,
  gameInfo,
  onClose
}: LegendaryModifyInstallModalProps) {
  const { t } = useTranslation('gamepage')
  const { libraryStatus, showDialogModal } = useContext(ContextProvider)
  const [details, setDetails] = useState<Record<string, DlcDetails>>({})
  const [uninstallTarget, setUninstallTarget] = useState<string | null>(null)
  const progress = useInstallProgress((state) =>
    dlcs.map(({ app_name }) => state[`${app_name}_legendary`])
  )
  const platform = gameInfo.install.platform

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      const entries = await Promise.all(
        dlcs.map(async ({ app_name }): Promise<[string, DlcDetails]> => {
          const [info, installInfo] = await Promise.all([
            getGameInfo(app_name, 'legendary'),
            platform
              ? getInstallInfo(app_name, 'legendary', platform)
              : Promise.resolve(null)
          ])
          return [
            app_name,
            {
              info: info ?? null,
              size: installInfo?.manifest?.download_size
            }
          ]
        })
      )
      if (!cancelled) setDetails(Object.fromEntries(entries))
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [dlcs, platform])

  const isInstalling = (appName: string) =>
    libraryStatus.some(
      (app) => app.appName === appName && app.status === 'installing'
    )

  const items: DLCListItem[] = dlcs.map(({ app_name, title }) => {
    const entry = details[app_name]
    const installing = isInstalling(app_name)
    return {
      id: app_name,
      title,
      checked: Boolean(entry?.info?.is_installed) || installing,
      disabled: !entry?.info,
      size: entry?.size,
      sizeLoading: !entry,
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
    const { install_path } = gameInfo.install
    if (!platform || !install_path) return
    const index = dlcs.findIndex(({ app_name }) => app_name === id)
    onClose()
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
    <ModalContent>
      {uninstallTarget && (
        <UninstallModal
          appName={uninstallTarget}
          runner="legendary"
          onClose={() => setUninstallTarget(null)}
          isDlc
        />
      )}
      <DLCList items={items} idPrefix="legendaryDlc" onToggle={onToggle} />
    </ModalContent>
  )
}
