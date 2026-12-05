import { useCallback, useEffect, useState } from 'react'

import type { GameInfo } from 'common/types'
import type { SteamCloudSyncStatus } from 'common/types/steam'

import useGlobalState from 'frontend/state/GlobalStateV2'
import Tooltip from '../Tooltip'
import { CLOUD_SYNC_ICONS, issueLevel, useCloudSyncStateLabels } from './state'
import './index.css'
import { subscribeCloudSyncStatus } from './statusEvents'

interface Props {
  gameInfo: GameInfo
  className?: string
}

/**
 * Steam Cloud sync indicator
 */
export default function CloudSyncStatus({ gameInfo, className }: Props) {
  const labels = useCloudSyncStateLabels()
  const [status, setStatus] = useState<SteamCloudSyncStatus | null>(null)
  const { openGameSettingsModal } = useGlobalState.keys('openGameSettingsModal')

  const { app_name: appName, runner } = gameInfo
  const supported = runner === 'steam' && gameInfo.is_installed

  useEffect(() => {
    if (!supported) return
    let cancelled = false

    void window.api.getSteamCloudSyncStatus(appName).then((result) => {
      if (!cancelled) setStatus(result)
    })

    // Pick up syncs triggered
    const removeListener = subscribeCloudSyncStatus(appName, (incoming) => {
      if (!cancelled) setStatus(incoming)
    })
    return () => {
      cancelled = true
      removeListener()
    }
  }, [supported, appName])

  // Open settings on the saves tab
  const openSettings = useCallback(
    (event: React.MouseEvent) => {
      event.preventDefault()
      event.stopPropagation()
      openGameSettingsModal(gameInfo, 'saves')
    },
    [openGameSettingsModal, gameInfo]
  )

  if (!supported || !status) return null

  const Icon = CLOUD_SYNC_ICONS[status.state]
  const level = issueLevel(status.state)

  return (
    <Tooltip content={labels[status.state]} asChild>
      <button
        type="button"
        className={`cloudSyncStatusButton state-${status.state}${
          className ? ` ${className}` : ''
        }`}
        aria-label={labels[status.state]}
        onClick={openSettings}
      >
        <Icon />
        {level !== 'none' && (
          <span
            className={`cloudSyncStatusDot${
              level === 'warning' ? ' warning' : ''
            }`}
          />
        )}
      </button>
    </Tooltip>
  )
}
