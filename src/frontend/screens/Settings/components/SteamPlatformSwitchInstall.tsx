import { useEffect, useState } from 'react'
import { ToggleSwitch } from 'frontend/components/UI'
import { useTranslation } from 'react-i18next'

/**
 * Aurelia setting: download a Steam game's other version when it is picked,
 * or only on the next launch.
 */
const SteamPlatformSwitchInstall = () => {
  const { t } = useTranslation()
  const [mode, setMode] = useState<'play' | 'switch'>()
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void window.api.getSteamPlatformSwitchInstall().then(setMode)
  }, [])

  // Not on Linux, or unreadable
  if (!mode) {
    return <></>
  }

  const toggle = async () => {
    // One call at a time
    if (busy) return
    const next = mode === 'switch' ? 'play' : 'switch'
    setBusy(true)
    setMode(next)
    try {
      setMode(await window.api.setSteamPlatformSwitchInstall(next))
    } catch {
      setMode(mode)
    } finally {
      setBusy(false)
    }
  }

  return (
    <ToggleSwitch
      description={t(
        'setting.steamPlatformSwitchInstall-description',
        'Start the download when you close the game settings after picking the Linux or Windows version of a Steam game, instead of on its next launch'
      )}
      htmlId="steamPlatformSwitchInstall"
      value={mode === 'switch'}
      disabled={busy}
      handleChange={() => void toggle()}
      title={t(
        'setting.steamPlatformSwitchInstall',
        'Download Steam game versions when switching'
      )}
    />
  )
}

export default SteamPlatformSwitchInstall
