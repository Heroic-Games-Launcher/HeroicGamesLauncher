import React, { useEffect, useMemo, useState } from 'react'
import ContextProvider from 'frontend/state/ContextProvider'
import { GameInfo, GameStatus, Status } from 'common/types'
import { hasProgress } from './hasProgress'
import { useTranslation } from 'react-i18next'
import { getStatusLabel, handleNonAvailableGames } from './constants'

export function useStatus(gameInfo: GameInfo, gameSize?: string) {
  const appName = gameInfo.app_name
  const { libraryStatus, epic, gog, humbleBundle } =
    React.useContext(ContextProvider)
  const [progress] = hasProgress(gameInfo.app_name, gameInfo.runner)
  const { t } = useTranslation('gamepage')

  const {
    thirdPartyManagedApp = undefined,
    is_installed,
    runner = 'sideload',
    isEAManaged,
    isUbisoftManaged
  } = gameInfo

  const gameStatus = useMemo<GameStatus | undefined>(
    () => libraryStatus.find((game: GameStatus) => game.appName === appName),
    [libraryStatus, appName]
  )

  const [isAvailable, setIsAvailable] = useState(true)

  const activeStatus =
    gameStatus?.status && gameStatus.status !== 'done'
      ? gameStatus.status
      : undefined
  const isUnsupportedThirdParty = Boolean(
    thirdPartyManagedApp && !isEAManaged && !isUbisoftManaged
  )
  const shouldCheckAvailability =
    !activeStatus &&
    !isUnsupportedThirdParty &&
    Boolean(is_installed && !thirdPartyManagedApp)

  useEffect(() => {
    if (!shouldCheckAvailability) return
    let cancelled = false

    handleNonAvailableGames(appName, runner)
      .then((gameAvailable) => {
        if (!cancelled) setIsAvailable(gameAvailable)
      })
      .catch((error) => {
        console.error('Failed to update the game status', error)
      })

    return () => {
      cancelled = true
    }
  }, [
    shouldCheckAvailability,
    appName,
    runner,
    libraryStatus,
    epic.library,
    gog.library,
    humbleBundle.library
  ])

  const status: Status = activeStatus
    ? activeStatus
    : isUnsupportedThirdParty
      ? 'notSupportedGame'
      : is_installed && !thirdPartyManagedApp
        ? isAvailable
          ? 'installed'
          : 'notAvailable'
        : 'notInstalled'

  const label = useMemo(
    () =>
      getStatusLabel({
        status,
        t,
        runner,
        size: gameSize,
        statusContext: gameStatus?.context,
        percent: progress.percent
      }),
    [status, t, runner, gameSize, gameStatus?.context, progress.percent]
  )

  return {
    label,
    status,
    statusContext: gameStatus?.context,
    folder: gameStatus?.folder
  }
}
