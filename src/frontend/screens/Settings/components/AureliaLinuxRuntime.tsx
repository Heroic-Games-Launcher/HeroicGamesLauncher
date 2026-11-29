import { useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SelectField } from 'frontend/components/UI'
import useSetting from 'frontend/hooks/useSetting'
import ContextProvider from 'frontend/state/ContextProvider'
import SettingsContext from '../SettingsContext'
import InfoTooltip from 'frontend/components/UI/InfoTooltip'
import { Box, MenuItem, Stack, Typography } from '@mui/material'
import type { SteamLinuxRuntimeChoice } from 'common/types/steam'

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
  // undefined: loading; null: unsupported
  const [effective, setEffective] = useState<string | null>()

  const shown = platform === 'linux' && !isDefault && runner === 'steam'

  useEffect(() => {
    if (!shown) return
    // Keeps Aurelia in step with Heroic
    void window.api
      .syncSteamLinuxRuntime(appName, choice)
      .then((value) => setEffective(value ?? null))
  }, [shown, appName, choice])

  if (!shown || effective === undefined || effective === null) {
    return <></>
  }

  // Proton picks its own runtime
  const choices = isLinuxNative
    ? CHOICES
    : CHOICES.filter((c) => c === 'auto' || c === 'none')

  // Effective is Steam's pick only on auto
  const autoLabel = !isLinuxNative
    ? t(
        'setting.aureliaLinuxRuntime.autoProton',
        'Auto, the runtime Proton requires'
      )
    : choice === 'auto'
      ? t(
          'setting.aureliaLinuxRuntime.autoNative',
          'Auto, like Steam ({{name}})',
          {
            name:
              RUNTIME_NAMES[effective] ??
              t('setting.aureliaLinuxRuntime.host', 'no container')
          }
        )
      : t('setting.aureliaLinuxRuntime.auto', 'Auto, like Steam')

  return (
    <Stack
      direction="row"
      alignItems="center"
      justifyContent="space-between"
      gap={2}
    >
      <Typography>
        {t('setting.aureliaLinuxRuntime.label', 'Steam Linux Runtime')}
      </Typography>
      <Box
        display="flex"
        flexDirection="row"
        alignItems="center"
        gap={2}
        width="60%"
        sx={{
          [`& .selectFieldWrapper`]: {
            paddingTop: 0,
            paddingBottom: 0
          }
        }}
      >
        <SelectField
          htmlId="aureliaLinuxRuntime"
          onChange={(event) =>
            setChoice(event.target.value as SteamLinuxRuntimeChoice)
          }
          value={choices.includes(choice) ? choice : 'auto'}
        >
          {choices.map((id) => (
            <MenuItem key={id} value={id}>
              {id === 'auto'
                ? autoLabel
                : id === 'none'
                  ? t('setting.aureliaLinuxRuntime.none', 'None (run on host)')
                  : RUNTIME_NAMES[id]}
            </MenuItem>
          ))}
        </SelectField>
        <InfoTooltip
          content={t(
            'help.aureliaLinuxRuntime',
            'Aurelia runs Steam games in the container Steam would use. Pick another runtime, or none to run the game on the host. Applies on the next launch.'
          )}
          label={t('setting.aureliaLinuxRuntime.label', 'Steam Linux Runtime')}
        />
      </Box>
    </Stack>
  )
}

export default AureliaLinuxRuntime
