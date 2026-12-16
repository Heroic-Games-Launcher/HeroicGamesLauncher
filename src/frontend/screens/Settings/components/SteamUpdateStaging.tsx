import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MenuItem } from '@mui/material'
import { SelectField } from 'frontend/components/UI'
import type { SteamUpdateStaging as Mode } from 'common/types/steam'

/** Aurelia setting: where game updates download. */
const SteamUpdateStaging = () => {
  const { t } = useTranslation()
  const [mode, setMode] = useState<Mode>()
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void window.api.getSteamUpdateStaging().then(setMode)
  }, [])

  // Loading, or unreadable
  if (!mode) {
    return <></>
  }

  const change = async (next: Mode) => {
    setBusy(true)
    setMode(next)
    try {
      setMode(await window.api.setSteamUpdateStaging(next))
    } catch {
      setMode(mode)
    } finally {
      setBusy(false)
    }
  }

  return (
    <SelectField
      htmlId="steamUpdateStaging"
      label={t('setting.steamUpdateStaging.label', 'Steam game updates')}
      description={t(
        'setting.steamUpdateStaging.description',
        'A separate copy lets Steam stay open while an update downloads, but needs free space. Updating in place needs no extra space, but Steam must stay closed.'
      )}
      value={mode}
      disabled={busy}
      onChange={(event) => void change(event.target.value as Mode)}
      extraClass="smaller"
    >
      <MenuItem value="auto">
        {t(
          'setting.steamUpdateStaging.auto',
          'Automatic (in place when space is low)'
        )}
      </MenuItem>
      <MenuItem value="stage">
        {t('setting.steamUpdateStaging.stage', 'Always use a separate copy')}
      </MenuItem>
      <MenuItem value="in-place">
        {t('setting.steamUpdateStaging.in-place', 'Always update in place')}
      </MenuItem>
    </SelectField>
  )
}

export default SteamUpdateStaging
