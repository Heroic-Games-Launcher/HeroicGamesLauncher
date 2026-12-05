import { useContext, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Heart, Puzzle, RefreshCw } from 'lucide-react'
import { GameInfo } from 'common/types'
import {
  SIDELOAD_PRESETS,
  getSideloadPreset,
  getSideloadPresetAppName
} from 'common/sideload_presets'
import { Button, Icon, Tooltip } from 'frontend/components/UI'
import ContextProvider from 'frontend/state/ContextProvider'
import GameContext from '../../GameContext'
import DotsMenu from './DotsMenu'
import MainButton from './MainButton'
import SettingsButton from './SettingsButton'
import CloudSyncStatus from 'frontend/components/UI/CloudSyncStatus'
import ScanGamesButton from './ScanGames'

// Per session: does the game have a Workshop
const workshopProbe = new Map<string, Promise<boolean>>()

function hasWorkshop(appId: string): Promise<boolean> {
  let probe = workshopProbe.get(appId)
  if (!probe) {
    probe = window.api
      .browseSteamWorkshop(appId, { sort: 'trend', count: 10, cursor: '*' })
      // Total counts hidden files too
      .then((page) => page.items.length > 0)
      .catch(() => {
        // Retry later, e.g. after login
        workshopProbe.delete(appId)
        return false
      })
    workshopProbe.set(appId, probe)
  }
  return probe
}

interface Props {
  gameInfo: GameInfo
  handlePlay: (gameInfo: GameInfo) => Promise<void>
  handleInstall: (
    is_installed: boolean
  ) => Promise<void | { status: 'done' | 'error' | 'abort' }>
  handleUpdate: () => void
  hasUpdate: boolean
  hideMainButton?: boolean
}

const GameActions = ({
  gameInfo,
  handlePlay,
  handleInstall,
  handleUpdate,
  hasUpdate,
  hideMainButton = false
}: Props) => {
  const { t } = useTranslation('gamepage')
  const { favouriteGames, platform } = useContext(ContextProvider)
  const { appName } = useContext(GameContext)

  const title = gameInfo.overrides?.title || gameInfo.title

  const isFavourite = useMemo(
    () => !!favouriteGames.list.find((game) => game.appName === appName),
    [favouriteGames, appName]
  )

  const isBrowserGame = gameInfo.install.platform === 'Browser'
  const preset =
    (gameInfo.presetId ? getSideloadPreset(gameInfo.presetId) : undefined) ??
    SIDELOAD_PRESETS.find(
      (candidate) =>
        candidate.kind === 'launcher' &&
        getSideloadPresetAppName(candidate) === gameInfo.app_name
    )
  const showScanGames =
    gameInfo.runner === 'sideload' &&
    preset?.kind === 'launcher' &&
    platform !== 'win32'

  const navigate = useNavigate()
  const isSteam = gameInfo.runner === 'steam'
  const [workshopAvailable, setWorkshopAvailable] = useState(false)
  useEffect(() => {
    if (!isSteam) return
    let cancelled = false
    void hasWorkshop(appName).then((available) => {
      if (!cancelled) setWorkshopAvailable(available)
    })
    return () => {
      cancelled = true
    }
  }, [isSteam, appName])

  return (
    <div className="gameActions">
      {!hideMainButton && (
        <MainButton
          gameInfo={gameInfo}
          handlePlay={handlePlay}
          handleInstall={handleInstall}
        />
      )}

      <DotsMenu gameInfo={gameInfo} handleUpdate={handleUpdate} />

      {showScanGames && preset && (
        <ScanGamesButton presetId={preset.id} launcherTitle={preset.title} />
      )}

      {!isBrowserGame && <SettingsButton gameInfo={gameInfo} />}

      {isSteam && workshopAvailable && (
        <Button
          variant="secondary"
          className="gameActions__workshop"
          onClick={() => navigate(`/workshop/${appName}`)}
          icon={<Icon glyph={Puzzle} size="lg" />}
        >
          {t('button.workshop', 'Workshop')}
        </Button>
      )}

      <Tooltip
        content={
          isFavourite
            ? t('button.unfavourite', 'Remove from Favourites')
            : t('button.favourite', 'Add to Favourites')
        }
        asChild
      >
        <Button
          variant="ghost"
          className="gameActions__favourite"
          aria-label={
            isFavourite
              ? t('button.unfavourite', 'Remove from Favourites')
              : t('button.favourite', 'Add to Favourites')
          }
          aria-pressed={isFavourite}
          onClick={() =>
            isFavourite
              ? favouriteGames.remove(appName)
              : favouriteGames.add(appName, title)
          }
          icon={
            <Icon
              glyph={Heart}
              size="lg"
              fill={isFavourite ? 'currentColor' : 'none'}
            />
          }
        />
      </Tooltip>

      {hasUpdate && (
        <Tooltip
          content={t('status.hasUpdates', 'New Version Available!')}
          asChild
        >
          <Button
            variant="ghost"
            className="gameActions__update"
            aria-label={t('status.hasUpdates', 'New Version Available!')}
            onClick={handleUpdate}
            icon={<Icon glyph={RefreshCw} size="lg" />}
          />
        </Tooltip>
      )}

      <CloudSyncStatus gameInfo={gameInfo} className="gamePageCloudSync" />
    </div>
  )
}

export default GameActions
