import { useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SelectField } from 'frontend/components/UI'
import useSetting from 'frontend/hooks/useSetting'
import ContextProvider from 'frontend/state/ContextProvider'
import SettingsContext from '../SettingsContext'
import { MenuItem } from '@mui/material'
import type {
  SteamLinuxRuntimeChoice,
  SteamLinuxRuntimeGame
} from 'common/types/steam'

// Names as they appear in the Steam client
const RUNTIME_NAMES: Record<string, string> = {
  scout: 'Steam Linux Runtime 1.0 (scout)',
  soldier: 'Steam Linux Runtime 2.0 (soldier)',
  sniper: 'Steam Linux Runtime 3.0 (sniper)',
  steamrt4: 'Steam Linux Runtime 4.0'
}

const CHOICES: SteamLinuxRuntimeChoice[] = [
  'auto',
  'none',
  'scout',
  'soldier',
  'sniper',
  'steamrt4'
]

/** Steam games: Aurelia's runtime container. */
function AureliaLinuxRuntime() {
  const { t } = useTranslation()
  const { platform } = useContext(ContextProvider)
  const { isDefault, isLinuxNative, runner, appName } =
    useContext(SettingsContext)
  const [choice, setChoice] = useSetting('aureliaLinuxRuntime', 'auto')
  // Aurelia's stored state, read once
  const [stored, setStored] = useState<SteamLinuxRuntimeGame>()

  // Only native builds use these
  const shown =
    platform === 'linux' && !isDefault && runner === 'steam' && isLinuxNative

  useEffect(() => {
    if (!shown) return
    void window.api.getSteamLinuxRuntime(appName).then(setStored)
  }, [shown, appName])

  if (!shown || stored?.supported === false) {
    return <></>
  }

  const change = async (value: SteamLinuxRuntimeChoice) => {
    setChoice(value)
    try {
      setStored(await window.api.setSteamLinuxRuntime(appName, value))
    } catch (error) {
      window.api.logError(
        `Could not set the Steam Linux Runtime: ${String(error)}`
      )
    }
  }

  // Auto's pick, if Aurelia stores auto
  const autoPick = stored?.choice === 'auto' ? stored.effective : undefined
  const autoName =
    autoPick === 'none'
      ? t('setting.aureliaLinuxRuntime.host', 'no container')
      : autoPick && (RUNTIME_NAMES[autoPick] ?? autoPick)
  const autoLabel =
    choice === 'auto' && autoName
      ? t('setting.aureliaLinuxRuntime.autoNative', 'Auto ({{name}})', {
          name: autoName
        })
      : t('setting.aureliaLinuxRuntime.auto', 'Auto')

  return (
    <SelectField
      htmlId="aureliaLinuxRuntime"
      label={t('setting.aureliaLinuxRuntime.label', 'Steam Linux Runtime')}
      info={t(
        'help.aureliaLinuxRuntime',
        'Aurelia runs Steam games in the container Steam would use. Pick another runtime, or none to run the game on the host. Applies on the next launch.'
      )}
      onChange={(event) =>
        void change(event.target.value as SteamLinuxRuntimeChoice)
      }
      value={CHOICES.includes(choice) ? choice : 'auto'}
    >
      {CHOICES.map((id) => (
        <MenuItem key={id} value={id}>
          {id === 'auto'
            ? autoLabel
            : id === 'none'
              ? t('setting.aureliaLinuxRuntime.none', 'None (run on host)')
              : RUNTIME_NAMES[id]}
        </MenuItem>
      ))}
    </SelectField>
  )
}

export default AureliaLinuxRuntime
