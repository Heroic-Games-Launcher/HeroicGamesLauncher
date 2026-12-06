import { GameInfo } from 'common/types'
import { DLCInfo } from 'common/types/legendary'
import GameDlcList from 'frontend/components/GameDlcList'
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
  return (
    <ModalContent>
      <GameDlcList gameInfo={gameInfo} dlcs={dlcs} onClose={onClose} />
    </ModalContent>
  )
}
