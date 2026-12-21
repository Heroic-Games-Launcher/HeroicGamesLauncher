import { useEffect, useState } from 'react'
import { ToggleSwitch } from 'frontend/components/UI'
import useSetting from 'frontend/hooks/useSetting'
import { useTranslation } from 'react-i18next'

const CheckUpdatesOnStartup = () => {
  const { t } = useTranslation()
  const [checkForUpdatesOnStartup, setCheckForUpdatesOnStartup] = useSetting(
    'checkForUpdatesOnStartup',
    true
  )
  const [showBetaReleases, setShowBetaReleases] = useSetting(
    'showBetaReleases',
    false
  )

  const [show, setShow] = useState(checkForUpdatesOnStartup)

  useEffect(() => {
    window.api.showUpdateSetting().then((s) => setShow(s))
  }, [])

  const notifySettingsChanged = async () => {
    try {
      await window.api.requestAppSettings()
    } finally {
      window.dispatchEvent(new Event('heroic-update-settings-changed'))
    }
  }

  if (!show) {
    return <></>
  }

  return (
    <>
      <ToggleSwitch
        description={t(
          'setting.checkForUpdatesOnStartup-description',
          'Look for a new Heroic version every time the app opens'
        )}
        htmlId="checkForUpdatesOnStartup"
        value={checkForUpdatesOnStartup}
        handleChange={() => {
          setCheckForUpdatesOnStartup(!checkForUpdatesOnStartup)
          void notifySettingsChanged()
        }}
        title={t(
          'setting.checkForUpdatesOnStartup',
          'Check for Heroic updates on startup'
        )}
      />
      {checkForUpdatesOnStartup && (
        <ToggleSwitch
          description={t(
            'setting.showBetaReleases-description',
            'Also include beta versions when checking for updates'
          )}
          htmlId="showBetaReleases"
          value={showBetaReleases}
          handleChange={() => {
            setShowBetaReleases(!showBetaReleases)
            void notifySettingsChanged()
          }}
          title={t('setting.showBetaReleases', 'Show beta releases')}
        />
      )}
    </>
  )
}

export default CheckUpdatesOnStartup
