import { useTranslation } from 'react-i18next'
import classNames from 'classnames'
import { useSound } from 'use-sound'

import './index.scss'

import { hasStatus } from 'frontend/hooks/hasStatus'

import BackHint from '../BackHint'

import type { GameInfo } from 'common/types'
import { useCallback, useContext, useEffect, useState } from 'react'
import {
  useCancelOnHold,
  useGamepadButtonHold,
  useGamepadComboHold,
  useGamepadInfo
} from '../../hooks'
import {
  BTN_R2,
  BTN_SELECT,
  getBackButtonIndex,
  getR2ButtonLabel,
  getSelectButtonLabel
} from '../../controller'
import { sendKill } from 'frontend/helpers'
import { launch } from 'frontend/helpers/library'
import ContextProvider from 'frontend/state/ContextProvider'
import startSound from 'frontend/assets/console-mode-game-start.mp3'

const CANCEL_HOLD_MS = 3000

interface Props {
  game: GameInfo
  onDismiss: () => void
}

export default function LaunchOverlay({ game, onDismiss }: Props) {
  const { t } = useTranslation()
  const { status, statusContext } = hasStatus(game)
  const isPlaying = status === 'playing'
  let label: string | null = null

  const { showDialogModal, consoleModeSounds } = useContext(ContextProvider)
  const [launchError, setLaunchError] = useState<string | null>(null)

  const handleDismiss = useCallback(() => {
    onDismiss()
  }, [onDismiss])

  // Turns a raw launch error into a user-facing message, with a friendlier
  // hint for the common "not logged in to Steam" case.
  const buildLaunchErrorMessage = useCallback(
    (errMsg?: string): string => {
      if (
        errMsg &&
        (errMsg.includes('not logged in') || errMsg.includes('aurelia login'))
      ) {
        return t(
          'console.launchErrorNotLoggedIn',
          'Failed to launch game. You must log in to Steam first.'
        )
      }
      if (errMsg) {
        return `${t('console.launchErrorPrefix', 'Failed to launch game:')} ${errMsg}`
      }
      return t(
        'console.launchError',
        'Failed to launch game. Check the logs for details.'
      )
    },
    [t]
  )

  // Held long enough, kills the game
  const { holdStart, startHold, stopHold } = useCancelOnHold({
    active: !launchError && !!game,
    holdMs: CANCEL_HOLD_MS,
    onCancel: () => {
      if (game) void sendKill(game.app_name, game.runner)

      // prevent UX from hanging in "Launching" mode
      handleDismiss()
    }
  })

  const [playStartSound, { sound: startSoundReady }] = useSound(startSound, {
    soundEnabled: consoleModeSounds
  })

  useEffect(() => {
    if (startSoundReady) playStartSound()
  }, [startSoundReady, playStartSound])

  // Escape quits when idle; hold it while launching to cancel.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()

      if (!e.repeat) startHold()
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Escape') stopHold()
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [startHold, stopHold])

  // Fire the launch exactly once on mount. On success the overlay closes; on
  // error it shows the failure and auto-dismisses after a short delay.
  // Intentionally not depending on the launch inputs.
  useEffect(() => {
    const showError = (errMsg?: string) => {
      setLaunchError(buildLaunchErrorMessage(errMsg))
      setTimeout(() => handleDismiss(), errMsg ? 5000 : 3000)
    }
    void launch({
      appName: game.app_name,
      t,
      runner: game.runner,
      hasUpdate: false,
      showDialogModal
    })
      .then((result) => {
        if (result.status === 'error') {
          showError(result.error)
          return
        }
        handleDismiss()
      })
      .catch((err) => {
        showError(err instanceof Error ? err.message : String(err))
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const { layout } = useGamepadInfo()
  // Back hold only while launching (#5520)
  useGamepadButtonHold(
    getBackButtonIndex(layout),
    (held) => (held ? startHold() : stopHold()),
    !!game && !isPlaying
  )
  // Select+R2 combo closes running game (#5577)
  useGamepadComboHold(
    [BTN_SELECT, BTN_R2],
    (held) => (held ? startHold() : stopHold()),
    !!game && isPlaying
  )
  // Discard pending hold on phase change
  useEffect(() => stopHold(), [isPlaying, stopHold])

  switch (status) {
    case 'syncing-saves':
      label = t('gamepage:status.syncingSaves', 'Syncing Saves')
      break
    case 'redist':
      label = t(
        'gamepage:status.redist',
        'Installing Redistributables ({{redist}})',
        { redist: statusContext || '' }
      )
      break
    case 'winetricks':
      label = t('gamepage:status.winetricks', 'Applying Winetricks fixes')
      break
    case 'launching':
      label = t('gamepage:status.launching', 'Launching')
      break
    case 'playing':
      label = t('gamepage:status.playing', 'Playing')
      break
  }

  return (
    <div className="consoleLaunchOverlay" role="status" aria-live="polite">
      {launchError ? (
        <div className="consoleLaunchError">
          <div className="consoleLaunchErrorIcon">!</div>
          <div className="consoleLaunchErrorText">{launchError}</div>
        </div>
      ) : (
        <>
          <div
            className={classNames('consoleLaunchSpinner', {
              idle: status === 'playing'
            })}
          />
          <div className="consoleLaunchText">
            {label || t('console.launching', 'Launching')}
          </div>
          <div className="consoleLaunchGameTitle">
            {game.overrides?.title || game.title}
          </div>
          <BackHint
            prefix={t('console.cancel.hintPrefix', 'Hold')}
            suffix={
              isPlaying
                ? t('console.close.hintSuffix', 'for 3s to close the game')
                : t('console.cancel.hintSuffix', 'for 3s to cancel')
            }
            buttons={
              isPlaying
                ? [getSelectButtonLabel(layout), getR2ButtonLabel(layout)]
                : undefined
            }
            active={holdStart != null}
          />
        </>
      )}
    </div>
  )
}
