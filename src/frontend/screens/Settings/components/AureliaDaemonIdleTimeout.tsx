import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MenuItem, SelectChangeEvent } from '@mui/material'
import { SelectField } from 'frontend/components/UI'

const PRESETS = [0, 5, 10, 15, 30, 60, 120]

const AureliaDaemonIdleTimeout = () => {
  const { t } = useTranslation()
  // Undefined: Aurelia lacks the option
  const [minutes, setMinutes] = useState<number>()
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    void window.api.getAureliaIdleTimeout().then((value) => {
      if (active) setMinutes(value)
    })
    return () => {
      active = false
    }
  }, [])

  if (minutes === undefined) return <></>

  const handleChange = async (event: SelectChangeEvent) => {
    const previous = minutes
    setMinutes(Number(event.target.value))
    setSaving(true)
    try {
      setMinutes(
        await window.api.setAureliaIdleTimeout(Number(event.target.value))
      )
    } catch (error) {
      window.api.logError(
        `Could not set the Aurelia idle timeout: ${String(error)}`
      )
      setMinutes(previous)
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
        "Aurelia's background service keeps your Steam session ready and exits once idle this long. It never stops in the middle of a download or a move. A running service follows a change within a minute."
      )}
      value={String(minutes)}
      disabled={saving}
      onChange={(event) => void handleChange(event)}
    >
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
