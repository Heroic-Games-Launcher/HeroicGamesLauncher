import { GameInfo } from 'common/types'
import { DLCInfo } from 'common/types/legendary'
import GameDlcList, { useDlcCatalog } from 'frontend/components/GameDlcList'
import { ModalContent } from 'frontend/components/UI/Modal'

interface LegendaryModifyInstallModalProps {
  dlcs: DLCInfo[]
  gameInfo: GameInfo
  onClose: () => void
}

export default function LegendaryModifyInstallModal({
  dlcs,
  gameInfo,
  onClose
}: LegendaryModifyInstallModalProps) {
  const catalog = useDlcCatalog('legendary', gameInfo.app_name)
  return (
    <ModalContent>
      <GameDlcList
        gameInfo={gameInfo}
        dlcs={dlcs}
        catalog={catalog}
        onClose={onClose}
      />
    </ModalContent>
  )
}
