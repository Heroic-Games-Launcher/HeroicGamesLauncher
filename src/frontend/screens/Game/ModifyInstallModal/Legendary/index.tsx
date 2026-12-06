import { GameInfo } from 'common/types'
import { DLCInfo } from 'common/types/legendary'
import LegendaryDlcList from 'frontend/components/GameDlcList/LegendaryDlcList'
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
      <LegendaryDlcList dlcs={dlcs} gameInfo={gameInfo} onClose={onClose} />
    </ModalContent>
  )
}
