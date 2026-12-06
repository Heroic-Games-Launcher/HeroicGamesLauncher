import { useMemo } from 'react'
import { GameInfo, InstallInfo } from 'common/types'
import { SteamDLCInfo } from 'common/types/steam'
import { DLCInfo as GOGDLCInfo } from 'common/types/gog'
import { DLCInfo as LegendaryDLCInfo } from 'common/types/legendary'
import GogDlcList from './GogDlcList'
import LegendaryDlcList from './LegendaryDlcList'
import SteamDlcList from './SteamDlcList'

interface Props {
  gameInfo: GameInfo
  installInfo?: InstallInfo | null
  steamDlcs?: SteamDLCInfo[]
  onSteamChange?: () => Promise<void>
  // Called before an install starts
  onClose?: () => void
}

// Owned DLCs from the install info
export function getOwnedDlcs(
  installInfo?: InstallInfo | null
): Array<GOGDLCInfo | LegendaryDLCInfo> {
  if (!installInfo || !('game' in installInfo)) return []
  const game = installInfo.game as { owned_dlc?: unknown }
  return Array.isArray(game.owned_dlc)
    ? (game.owned_dlc as Array<GOGDLCInfo | LegendaryDLCInfo>)
    : []
}

// One DLC list for every store
const GameDlcList = ({
  gameInfo,
  installInfo,
  steamDlcs = [],
  onSteamChange = () => Promise.resolve(),
  onClose
}: Props) => {
  const ownedDlcs = useMemo(() => getOwnedDlcs(installInfo), [installInfo])

  switch (gameInfo.runner) {
    case 'steam':
      return <SteamDlcList dlcs={steamDlcs} onChange={onSteamChange} />
    case 'legendary':
      return (
        <LegendaryDlcList
          dlcs={ownedDlcs as LegendaryDLCInfo[]}
          gameInfo={gameInfo}
          onClose={onClose}
        />
      )
    case 'gog':
      return <GogDlcList dlcs={ownedDlcs as GOGDLCInfo[]} gameInfo={gameInfo} />
    default:
      return null
  }
}

export default GameDlcList
