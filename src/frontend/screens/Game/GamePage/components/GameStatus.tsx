import React, { useContext } from 'react'
import GameContext from '../../GameContext'
import { GameInfo, InstallProgress } from 'common/types'
import { getProgress } from 'frontend/helpers'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import classNames from 'classnames'
import { ProgressBar } from 'frontend/components/UI'
import SteamShaderStatus from './SteamShaderStatus'

interface Props {
  gameInfo: GameInfo
  progress: InstallProgress
}

const GameStatus = ({ gameInfo, progress }: Props) => {
  const { t } = useTranslation('gamepage')
  const { runner, is, statusContext } = useContext(GameContext)

  function getInstallLabel(
    is_installed: boolean,
    notAvailable?: boolean,
    statusContext?: string
  ): React.ReactNode {
    const { eta, bytes, percent } = progress

    if (runner === 'gog' && is.notInstallable) {
      return t(
        'status.gog-goodie',
        "This game doesn't appear to be installable. Check downloadable content on https://gog.com/account"
      )
    }

    if (is.notSupportedGame) {
      return t(
        'status.this-game-uses-third-party',
        'This game uses third party launcher and it is not supported yet'
      )
    }

    if (notAvailable) {
      return t('status.gameNotAvailable', 'Game not available')
    }

    if (is.installingRedist) {
      return t('status.redist', 'Installing Redistributables ({{redist}})', {
        redist: statusContext || ''
      })
    }

    if (is.uninstalling) {
      return t('status.uninstalling', 'Uninstalling')
    }

    if (is.reparing) {
      return `${t('status.reparing')} ${percent ? `${percent}%` : '...'}`
    }

    if (is.moving) {
      // Same shape as an install: amount done and time left, next to the bar.
      if (percent !== undefined && bytes) {
        return `${t('status.moving-short', 'Moving')} ${bytes}${
          eta ? ` \u00b7 ETA ${eta}` : ''
        }`
      }

      // Steam: sizing the install and closing Steam come before the copy.
      // Other stores report no progress, so they keep the long-running text.
      return runner === 'steam'
        ? `${t('status.moving-preparing', 'Preparing')} ...`
        : `${t('status.moving', 'Moving Installation, please wait')} ...`
    }

    const currentProgress =
      getProgress(progress) >= 99
        ? ''
        : `${
            percent && bytes
              ? `${bytes}${eta ? ` \u00b7 ETA ${eta}` : ''}`
              : '...'
          }`

    if (statusContext === 'paused') {
      return t('status.paused', 'Paused')
    }

    if (is.updating && is_installed) {
      if (!currentProgress) {
        return `${t('status.processing', 'Processing files, please wait')}...`
      }
      if (eta && eta.includes('verifying')) {
        return `${t('status.reparing')}: ${percent} [${bytes}]`
      }
      return `${t('status.updating')} ${currentProgress}`
    }

    if (!is.updating && (is.installing || is.importing)) {
      if (!currentProgress) {
        return `${t('status.processing', 'Processing files, please wait')}...`
      }
      const statusString = is.importing
        ? t('status.importing', 'Importing')
        : t('status.installing', 'Installing')
      return `${statusString} ${currentProgress}`
    }

    if (is.queued) {
      return `${t('status.queued', 'Queued')}`
    }

    if (is_installed) {
      return null
    }

    return t('status.notinstalled')
  }

  const label = getInstallLabel(
    gameInfo.is_installed,
    is.notAvailable,
    statusContext
  )
  const moveHasProgress = progress.percent !== undefined && !!progress.bytes
  // A Steam move shows the animated "preparing" bar until the copy reports.
  const preparingMove = is.moving && runner === 'steam' && !moveHasProgress
  const showProgress =
    is.installing ||
    is.updating ||
    (is.moving && (moveHasProgress || preparingMove))

  if (!label && !showProgress) {
    return runner === 'steam' ? (
      <SteamShaderStatus appName={gameInfo.app_name} />
    ) : null
  }

  return (
    <div className="gameStatus">
      {showProgress && (
        <ProgressBar
          tone={preparingMove ? 'warning' : 'success'}
          size="md"
          showValue
          className="installProgress"
          value={preparingMove ? undefined : getProgress(progress)}
          label={
            statusContext === 'paused'
              ? t('status.paused', 'Paused')
              : is.moving
                ? t('status.moving-short', 'Moving')
                : t('status.installing', 'Installing')
          }
        />
      )}
      <p
        className={classNames('gameStatus__label', {
          'gameStatus__label--busy': is.installing
        })}
      >
        {is.installing ? <Link to={'/download-manager'}>{label}</Link> : label}
      </p>
    </div>
  )
}

export default GameStatus
