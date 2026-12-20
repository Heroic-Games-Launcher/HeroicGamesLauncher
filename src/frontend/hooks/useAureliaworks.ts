import { useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import useSetting from 'frontend/hooks/useSetting'
import ContextProvider from 'frontend/state/ContextProvider'
import type {
  AureliaworksChange,
  AureliaworksResult,
  AureliaworksSettings
} from 'common/types/steam'

/** No library to switch on yet. */
export const isLibraryMissing = (result: AureliaworksResult) =>
  !!result.error?.includes('no stand-in is installed')

/** Reads and changes Aurelia's aureliaworks settings. */
export function useAureliaworks(enabled = true) {
  const { t } = useTranslation()
  const { showDialogModal } = useContext(ContextProvider)
  const [altAureliaBin] = useSetting('altAureliaBin', '')
  // Undefined: Aurelia lacks aureliaworks
  const [settings, setSettings] = useState<AureliaworksSettings>()
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!enabled) return
    let active = true
    void window.api.getAureliaworksSettings().then((result) => {
      if (active) setSettings(result)
    })
    return () => {
      active = false
    }
  }, [altAureliaBin, enabled])

  const save = async (change: AureliaworksChange) => {
    setSaving(true)
    try {
      const result = await window.api.setAureliaworksSettings(change)
      if (result.settings) {
        setSettings(result.settings)
        return result
      }
      showDialogModal({
        type: 'ERROR',
        title: t(
          'setting.aureliaworks.error',
          'Could not change the aureliaworks settings'
        ),
        message: isLibraryMissing(result)
          ? t(
              'setting.aureliaworks.not-installed',
              'The aureliaworks library is not installed. Download it below first.'
            )
          : result.error
      })
      return result
    } finally {
      setSaving(false)
    }
  }

  /** Warns about bans before allowing. */
  const allowGame = (appId: string, name: string, onAllowed?: () => void) =>
    showDialogModal({
      type: 'MESSAGE',
      title: t(
        'setting.aureliaworks.allow-confirm-title',
        'Use aureliaworks with anti-cheat in {{game}}?',
        { game: name, interpolation: { escapeValue: false } }
      ),
      message: t(
        'setting.aureliaworks.allow-confirm',
        'Anti-cheat may ban your Steam account, because the game does not run with the real Steam client. Multiplayer is not expected to work.'
      ),
      buttons: [
        {
          text: t('setting.aureliaworks.confirm', 'Allow'),
          onClick: () =>
            void save({ allow: appId }).then((result) => {
              if (result.settings) onAllowed?.()
            })
        },
        { text: t('box.cancel', 'Cancel') }
      ]
    })

  return { settings, saving, save, allowGame }
}
