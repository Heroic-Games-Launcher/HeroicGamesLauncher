import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { Boxes, Gamepad2, Package, Store } from 'lucide-react'
import { SettingsCard } from 'frontend/components/UI'
import ContextProvider from 'frontend/state/ContextProvider'
import {
  AltAureliaBin,
  AltGOGdlBin,
  AltLegendaryBin,
  AltNileBin,
  AureliaDaemonIdleTimeout,
  AureliaworksSettings,
  DefaultSteamPath,
  DisableGOGPresence,
  EgsSettings,
  LegendaryApiTimeout,
  ShowValveProton,
  SteamLinuxRuntimeSettings,
  WindowsSteamRuntime
} from '../../components'

export default function RunnersSettings() {
  const { t } = useTranslation()
  const { platform } = useContext(ContextProvider)
  const isLinux = platform === 'linux'

  return (
    <div className="settingsSections">
      <SettingsCard
        glyph={Gamepad2}
        title={t('settings.section.epic', 'Epic Games')}
      >
        <AltLegendaryBin />
        <LegendaryApiTimeout />
        <EgsSettings />
      </SettingsCard>

      <SettingsCard glyph={Store} title={t('settings.section.gog', 'GOG')}>
        <AltGOGdlBin />
        <DisableGOGPresence />
      </SettingsCard>

      <SettingsCard
        glyph={Package}
        title={t('settings.section.amazon', 'Amazon Games')}
      >
        <AltNileBin />
      </SettingsCard>

      <SettingsCard glyph={Boxes} title={t('settings.section.steam', 'Steam')}>
        <AltAureliaBin />
        <DefaultSteamPath />
        <WindowsSteamRuntime />
        {isLinux && <ShowValveProton />}
        {isLinux && <SteamLinuxRuntimeSettings />}
        <AureliaDaemonIdleTimeout />
        <AureliaworksSettings />
      </SettingsCard>
    </div>
  )
}
