import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MenuItem, SelectChangeEvent } from '@mui/material'
import { SelectField } from 'frontend/components/UI'

const PRESETS = [0, 5, 10, 15, 30, 60, 120]
/** Select value: exit with Heroic. */
const WITH_HEROIC = 'heroic'

const AureliaDaemonIdleTimeout = () => {
  const { t } = useTranslation()
  // Undefined: Aurelia lacks the option
  const [minutes, setMinutes] = useState<number>()
  // Undefined: Aurelia lacks --owner-pid
  const [withHeroic, setWithHeroic] = useState<boolean>()
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    void Promise.all([
      window.api.getAureliaIdleTimeout(),
      window.api.getAureliaExitWithHeroic()
    ]).then(([idle, linked]) => {
      if (!active) return
      setMinutes(idle)
      setWithHeroic(linked)
    })
    return () => {
      active = false
    }
  }, [])

  if (minutes === undefined) return <></>

  const handleChange = async (event: SelectChangeEvent) => {
    const previous = { minutes, withHeroic }
    const linked = event.target.value === WITH_HEROIC
    setSaving(true)
    try {
      if (withHeroic !== undefined) {
        setWithHeroic(await window.api.setAureliaExitWithHeroic(linked))
      }
      // Owner link overrides the timeout
      if (!linked) {
        const value = Number(event.target.value)
        setMinutes(value)
        setMinutes(await window.api.setAureliaIdleTimeout(value))
      }
    } catch (error) {
      window.api.logError(
        `Could not set the Aurelia idle timeout: ${String(error)}`
      )
      setMinutes(previous.minutes)
      setWithHeroic(previous.withHeroic)
    } finally {
      setSaving(false)
    }
  }

  // Keep CLI-set values selectable
  const options = PRESETS.includes(minutes)
    ? PRESETS
    : [...PRESETS, minutes].sort((a, b) => a - b)

  return (
    <SelectField
      htmlId="setting-aurelia-idle-timeout"
      label={t(
        'setting.aurelia-idle-timeout',
        'Stop the Steam background service after'
      )}
      info={t(
        'setting.aurelia-idle-timeout-description',
        'Aurelia\'s background service keeps your Steam session ready and exits once idle this long. It never stops in the middle of a download or a move. A running service follows a change within a minute. With "Heroic closes" it stops when Heroic exits.'
      )}
      value={withHeroic ? WITH_HEROIC : String(minutes)}
      disabled={saving}
      onChange={(event) => void handleChange(event)}
    >
      {withHeroic !== undefined && (
        <MenuItem value={WITH_HEROIC}>
          {t('setting.aurelia-idle-timeout-heroic', 'Heroic closes')}
        </MenuItem>
      )}
      {options.map((value) => (
        <MenuItem key={value} value={String(value)}>
          {value === 0
            ? t('setting.aurelia-idle-timeout-never', 'Never')
            : t('setting.aurelia-idle-timeout-minutes', '{{count}} minutes', {
                count: value
              })}
        </MenuItem>
      ))}
    </SelectField>
  )
}

export default AureliaDaemonIdleTimeout
