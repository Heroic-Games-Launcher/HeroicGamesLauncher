import { useContext, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MenuItem } from '@mui/material'
import { Download, Plus } from 'lucide-react'
import { Button, Icon, SelectField, SettingRow } from 'frontend/components/UI'
import TextInputWithIconField from 'frontend/components/UI/TextInputWithIconField'
import {
  isLibraryMissing,
  useAureliaworks
} from 'frontend/hooks/useAureliaworks'
import ContextProvider from 'frontend/state/ContextProvider'
import type {
  AureliaworksMode,
  AureliaworksSteamInstall
} from 'common/types/steam'

/** Aurelia's stand-in for the Steam client. */
const AureliaworksSettings = () => {
  const { t } = useTranslation()
  const { platform, steam } = useContext(ContextProvider)
  const { settings, saving, save, allowGame } = useAureliaworks()
  const [downloading, setDownloading] = useState(false)
  // Version downloaded in this session
  const [release, setRelease] = useState<string>()
  // Mode waiting for a library
  const [pendingMode, setPendingMode] = useState<AureliaworksMode>()
  const [newGame, setNewGame] = useState('')

  if (!settings) {
    return <></>
  }

  const mode = pendingMode ?? settings.mode

  const changeMode = async (newMode: AureliaworksMode) => {
    setPendingMode(undefined)
    const result = await save({ mode: newMode })
    if (isLibraryMissing(result)) setPendingMode(newMode)
  }

  const download = async () => {
    setDownloading(true)
    const result = await save({ install: true, mode: pendingMode })
    setDownloading(false)
    if (!result.settings) return
    setPendingMode(undefined)
    setRelease(result.release)
  }

  const gameName = (appId: string) =>
    steam.library.find((game) => game.app_name === appId)?.title

  const appId = newGame.trim()
  const canAllow =
    /^[1-9]\d{0,9}$/.test(appId) && !settings.allowedGames.includes(appId)

  const allowNewGame = () => {
    if (!canAllow) return
    allowGame(appId, gameName(appId) ?? appId, () => setNewGame(''))
  }

  return (
    <>
      <SelectField
        htmlId="aureliaworksMode"
        label={t(
          'setting.aureliaworks.mode',
          'Run Steam games without the Steam client (experimental)'
        )}
        info={t(
          'setting.aureliaworks.mode-description',
          'Games load aureliaworks in place of the Steam client. It gets its answers from Steam through Aurelia. It does not support every game, and multiplayer may not connect. Applies from the next launch.'
        )}
        value={mode}
        disabled={saving}
        onChange={(event) =>
          void changeMode(event.target.value as AureliaworksMode)
        }
      >
        <MenuItem value="off">
          {t('setting.aureliaworks.mode-off', 'Never')}
        </MenuItem>
        <MenuItem value="auto">
          {t(
            'setting.aureliaworks.mode-auto',
            'Only while Steam is not running'
          )}
        </MenuItem>
        <MenuItem value="on">
          {t('setting.aureliaworks.mode-on', 'Always')}
        </MenuItem>
      </SelectField>

      {mode !== 'off' && (
        <SettingRow
          label={t('setting.aureliaworks.library', 'aureliaworks library')}
          description={
            release
              ? t(
                  'setting.aureliaworks.library-installed',
                  'Version {{version}} is installed.',
                  { version: release }
                )
              : t(
                  'setting.aureliaworks.library-description',
                  'Downloads the latest release from GitHub.'
                )
          }
        >
          <Button
            variant="secondary"
            icon={<Icon glyph={Download} size="md" />}
            disabled={saving}
            onClick={() => void download()}
          >
            {downloading
              ? t('setting.aureliaworks.downloading', 'Downloading...')
              : pendingMode
                ? t('setting.aureliaworks.download', 'Download')
                : t('setting.aureliaworks.update', 'Update')}
          </Button>
        </SettingRow>
      )}

      {settings.mode !== 'off' && (
        <>
          {platform === 'linux' && (
            <SelectField
              htmlId="aureliaworksSteamInstall"
              label={t(
                'setting.aureliaworks.steam-install',
                'Steam installation for aureliaworks'
              )}
              info={t(
                'setting.aureliaworks.steam-install-description',
                'Windows games use the prefix and Steam files of this installation. Automatic uses Windows Steam if it is installed, otherwise Steam on this computer.'
              )}
              value={settings.steamInstall}
              disabled={saving}
              onChange={(event) =>
                void save({
                  steamInstall: event.target.value as AureliaworksSteamInstall
                })
              }
            >
              <MenuItem value="auto">
                {t('setting.aureliaworks.steam-install-auto', 'Automatic')}
              </MenuItem>
              <MenuItem value="in-wine">
                {t(
                  'setting.aureliaworks.steam-install-in-wine',
                  'Windows Steam (Wine)'
                )}
              </MenuItem>
              <MenuItem value="host">
                {t(
                  'setting.aureliaworks.steam-install-host',
                  'Steam on this computer'
                )}
              </MenuItem>
            </SelectField>
          )}

          <TextInputWithIconField
            htmlId="aureliaworksAllowGame"
            label={t(
              'setting.aureliaworks.allow',
              'Allow a game with anti-cheat'
            )}
            info={t(
              'setting.aureliaworks.allow-description',
              'aureliaworks is not used for games with VAC, EasyAntiCheat or BattlEye unless you allow them here. Anti-cheat may ban your Steam account.'
            )}
            placeholder={t('setting.aureliaworks.allow-app-id', 'Steam app ID')}
            value={newGame}
            disabled={saving}
            onChange={setNewGame}
            onKeyDown={(event) => {
              if (event.key === 'Enter') allowNewGame()
            }}
            icon={<Icon glyph={Plus} size="md" />}
            onIconClick={allowNewGame}
          />
          {settings.allowedGames.map((id) => (
            <SettingRow
              key={id}
              label={gameName(id) ?? id}
              description={t(
                'setting.aureliaworks.allowed',
                'Allowed despite anti-cheat'
              )}
            >
              <Button
                variant="secondary"
                size="sm"
                disabled={saving}
                onClick={() => void save({ disallow: id })}
              >
                {t('setting.aureliaworks.disallow', 'Remove')}
              </Button>
            </SettingRow>
          ))}
        </>
      )}
    </>
  )
}

export default AureliaworksSettings
