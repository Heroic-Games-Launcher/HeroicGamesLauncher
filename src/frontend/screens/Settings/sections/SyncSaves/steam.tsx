import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Cloud } from 'lucide-react'
import type { SteamCloudSyncStatus } from 'common/types/steam'
import { EmptyState, ToggleSwitch } from 'frontend/components/UI'
import SteamCloudSyncPanel from 'frontend/components/UI/CloudSyncStatus/SteamCloudSyncPanel'
import 'frontend/components/UI/CloudSyncStatus/index.css'
import { subscribeCloudSyncStatus } from 'frontend/components/UI/CloudSyncStatus/statusEvents'

interface Props {
  appName: string
  autoSyncSaves: boolean
  setAutoSyncSaves: (value: boolean) => void
}

export default function SteamSyncSaves({
  appName,
  autoSyncSaves,
  setAutoSyncSaves
}: Props) {
  const { t } = useTranslation()
  const [status, setStatus] = useState<SteamCloudSyncStatus | null>(null)

  useEffect(() => {
    let cancelled = false
    void window.api.getSteamCloudSyncStatus(appName).then((result) => {
      if (!cancelled) setStatus(result)
    })
    // Follow syncs started elsewhere
    const removeListener = subscribeCloudSyncStatus(appName, (incoming) => {
      if (!cancelled) setStatus(incoming)
    })
    return () => {
      cancelled = true
      removeListener()
    }
  }, [appName])

  if (!status) {
    return (
      <EmptyState
        glyph={Cloud}
        title={t('cloudSync.hint.checking', 'Checking Steam Cloud…')}
      />
    )
  }

  return (
    <>
      <ToggleSwitch
        htmlId="autosync"
        value={autoSyncSaves}
        handleChange={() => setAutoSyncSaves(!autoSyncSaves)}
        title={t('setting.autosync')}
      />
      <SteamCloudSyncPanel appName={appName} status={status} />
    </>
  )
}
