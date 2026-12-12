import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ToggleSwitch } from 'frontend/components/UI'
import type { SteamLinuxRuntimeSettings as Settings } from 'common/types/steam'

/** Aurelia's global Steam Linux Runtime switches. */
const SteamLinuxRuntimeSettings = () => {
  const { t } = useTranslation()
  const [settings, setSettings] = useState<Settings>()
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    void window.api.getSteamLinuxRuntimeSettings().then(setSettings)
  }, [])

  // Older Aurelia has no runtime support
  if (!settings?.supported) {
    return <></>
  }

  const toggle = async (key: 'enabled' | 'autoInstall') => {
    setSaving(true)
    try {
      setSettings(
        await window.api.setSteamLinuxRuntimeSetting(key, !settings[key])
      )
    } catch (error) {
      window.api.logError(
        `Could not change the Steam Linux Runtime ${key} setting: ${String(error)}`
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <ToggleSwitch
        htmlId="steamLinuxRuntime"
        value={settings.enabled}
        disabled={saving}
        handleChange={() => void toggle('enabled')}
        title={t(
          'setting.steam_linux_runtime.enabled',
          'Run Steam games in the Steam Linux Runtime'
        )}
        description={t(
          'setting.steam_linux_runtime.enabled-description',
          'Like Steam: native games use the runtime Steam picks for them, Proton runs in the runtime it requires. Games can override this in their settings.'
        )}
      />
      <ToggleSwitch
        htmlId="steamLinuxRuntimeAutoInstall"
        value={settings.autoInstall}
        disabled={saving}
        handleChange={() => void toggle('autoInstall')}
        title={t(
          'setting.steam_linux_runtime.auto-install',
          'Download missing Steam Linux Runtimes before launching'
        )}
        description={t(
          'setting.steam_linux_runtime.auto-install-description',
          'When off, a game whose runtime is missing runs without it.'
        )}
      />
    </>
  )
}

export default SteamLinuxRuntimeSettings
