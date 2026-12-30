import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { ToggleSwitch } from 'frontend/components/UI'
import { useAureliaworks } from 'frontend/hooks/useAureliaworks'
import ContextProvider from 'frontend/state/ContextProvider'
import SettingsContext from '../SettingsContext'

/** Steam games: aureliaworks despite anti-cheat. */
const AureliaworksAllowAnticheat = () => {
  const { t } = useTranslation()
  const { platform } = useContext(ContextProvider)
  const { isDefault, isMacNative, runner, appName, gameInfo } =
    useContext(SettingsContext)
  // Aureliaworks needs Linux or Wine
  const supported =
    !isDefault && runner === 'steam' && platform !== 'win32' && !isMacNative
  const { settings, saving, save, allowGame } = useAureliaworks(supported)

  if (!supported || !settings) {
    return <></>
  }

  const allowed = settings.allowedGames.includes(appName)
  if (settings.mode === 'off' && !allowed) {
    return <></>
  }

  return (
    <ToggleSwitch
      htmlId="aureliaworksAllowAnticheat"
      value={allowed}
      disabled={saving}
      handleChange={() => {
        if (allowed) void save({ disallow: appName })
        else allowGame(appName, gameInfo?.title ?? appName)
      }}
      title={t(
        'setting.aureliaworks.allow-this-game',
        'Use aureliaworks despite anti-cheat'
      )}
      description={t(
        'setting.aureliaworks.allow-this-game-description',
        'Only matters if this game uses VAC, EasyAntiCheat or BattlEye. Anti-cheat may ban your Steam account.'
      )}
    />
  )
}

export default AureliaworksAllowAnticheat
