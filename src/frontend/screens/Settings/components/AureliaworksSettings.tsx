import { useContext, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MenuItem } from '@mui/material'
import { Plus } from 'lucide-react'
import {
  Button,
  Icon,
  PathSelectionBox,
  SelectField,
  SettingRow
} from 'frontend/components/UI'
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
  // Library picked in this session
  const [source, setSource] = useState('')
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

  const shownPath = source || settings.customPath || ''

  const changePath = async (path: string) => {
    // Blur also reports unchanged paths
    if (path === shownPath) return
    setSource(path)
    if (!path && !settings.customPath) return
    const result = await save({ path, mode: pendingMode })
    if (result.settings) setPendingMode(undefined)
    else setSource('')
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
        <PathSelectionBox
          htmlId="aureliaworksPath"
          type="file"
          label={t(
            'setting.aureliaworks.path',
            'Install or update the aureliaworks library'
          )}
          info={t(
            'setting.aureliaworks.path-description',
            'Choose a built libsteamclient.so or steamclient DLL, or enter the path of an aureliaworks checkout. Aurelia copies it to {{dir}}, so choose it again after every new build.',
            {
              dir: settings.installDir ?? '',
              interpolation: { escapeValue: false }
            }
          )}
          path={shownPath}
          placeholder={t(
            'setting.aureliaworks.path-placeholder',
            'Choose a library to install...'
          )}
          pathDialogTitle={t(
            'setting.aureliaworks.path-dialog',
            'Select the aureliaworks library'
          )}
          disabled={saving}
          onPathChange={(path) => void changePath(path)}
        />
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
