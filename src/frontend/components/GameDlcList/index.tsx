import { useTranslation } from 'react-i18next'
import {
  DlcCatalogEntry,
  GameInfo,
  InstallInfo,
  InstallPlatform
} from 'common/types'
import { SteamDLCInfo } from 'common/types/steam'
import { DLCInfo as GOGDLCInfo } from 'common/types/gog'
import { DLCInfo as LegendaryDLCInfo } from 'common/types/legendary'
import GogDlcList from './GogDlcList'
import LegendaryDlcList from './LegendaryDlcList'
import SelectDlcList, { DlcSelection } from './SelectDlcList'
import SteamDlcList from './SteamDlcList'
import type { StoreDlc } from './useDlcRows'

export type { DlcSelection } from './SelectDlcList'
export { useDlcCatalog } from './useDlcCatalog'

interface Props {
  gameInfo: GameInfo
  // Epic/GOG owned DLCs
  dlcs?: StoreDlc[]
  steamDlcs?: SteamDLCInfo[]
  // Store DLCs incl. unowned
  catalog?: DlcCatalogEntry[]
  onSteamChange?: () => Promise<void>
  // Given: pick DLCs instead of managing
  selection?: DlcSelection
  platform?: InstallPlatform
  language?: string
  // Closes the host view first
  onClose?: () => void
}

// Owned DLCs from the install info
export function getOwnedDlcs(installInfo?: InstallInfo | null): StoreDlc[] {
  if (!installInfo || !('game' in installInfo)) return []
  const game = installInfo.game as { owned_dlc?: unknown }
  return Array.isArray(game.owned_dlc) ? (game.owned_dlc as StoreDlc[]) : []
}

// One DLC list for every store
const GameDlcList = ({
  gameInfo,
  dlcs = [],
  steamDlcs = [],
  catalog = [],
  onSteamChange = () => Promise.resolve(),
  selection,
  platform,
  language,
  onClose
}: Props) => {
  const { t } = useTranslation()

  if (selection) {
    return (
      <SelectDlcList
        title={t('install.dlc.title', 'Select to install')}
        runner={gameInfo.runner}
        dlcs={dlcs}
        catalog={catalog}
        selection={selection}
        platform={platform}
        language={language}
        onClose={onClose}
      />
    )
  }

  const title = t('dlc.manageTitle', 'Manage DLCs')
  switch (gameInfo.runner) {
    case 'steam':
      return (
        <SteamDlcList title={title} dlcs={steamDlcs} onChange={onSteamChange} />
      )
    case 'legendary':
      return (
        <LegendaryDlcList
          title={title}
          dlcs={dlcs as LegendaryDLCInfo[]}
          catalog={catalog}
          gameInfo={gameInfo}
          onClose={onClose}
        />
      )
    case 'gog':
      return (
        <GogDlcList
          title={title}
          dlcs={dlcs as GOGDLCInfo[]}
          catalog={catalog}
          gameInfo={gameInfo}
          onClose={onClose}
        />
      )
    default:
      return null
  }
}

export default GameDlcList
