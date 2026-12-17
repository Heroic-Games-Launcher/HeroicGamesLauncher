import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { CloudDownload, HardDrive, Package } from 'lucide-react'
import { GameInfo } from 'common/types'
import { size } from 'frontend/helpers'
import { DetailList } from 'frontend/components/UI'
import type { DetailItem } from 'frontend/components/UI/DetailList'
import ContextProvider from 'frontend/state/ContextProvider'
import GameContext from '../../GameContext'

interface Props {
  gameInfo: GameInfo
}

const DownloadSizeInfo = ({ gameInfo }: Props) => {
  const { t } = useTranslation('gamepage')
  const { gameInstallInfo, runner } = useContext(GameContext)
  const { connectivity } = useContext(ContextProvider)

  if (
    connectivity.status !== 'online' ||
    gameInfo.is_installed ||
    runner === 'sideload'
  ) {
    return null
  }

  if (gameInfo.thirdPartyManagedApp) {
    return (
      <div className="downloadSizeInfo">
        <DetailList
          layout="inline"
          items={[
            {
              glyph: Package,
              label: t('info.third-party-app', 'Third-Party Manager'),
              value: gameInfo.isEAManaged
                ? 'EA app'
                : gameInfo.thirdPartyManagedApp
            }
          ]}
        />
      </div>
    )
  }

  const downloadSize = gameInstallInfo?.manifest?.download_size
  const installSize = gameInstallInfo?.manifest?.disk_size

  const items: DetailItem[] = [
    {
      glyph: CloudDownload,
      label: t('game.downloadSize', 'Download Size'),
      value: downloadSize
        ? size(Number(downloadSize))
        : `${t('game.getting-download-size', 'Geting download size')}...`
    },
    {
      glyph: HardDrive,
      label: t('game.installSize', 'Install Size'),
      value: installSize
        ? size(Number(installSize))
        : `${t('game.getting-install-size', 'Geting install size')}...`
    }
  ]

  return (
    <div className="downloadSizeInfo">
      <DetailList layout="inline" items={items} columns={2} />
    </div>
  )
}

export default DownloadSizeInfo
