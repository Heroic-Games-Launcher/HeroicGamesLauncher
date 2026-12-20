import { useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MenuItem } from '@mui/material'
import { Plus, Upload } from 'lucide-react'
import { Button, Icon, SelectField, SettingRow } from 'frontend/components/UI'
import TextInputWithIconField from 'frontend/components/UI/TextInputWithIconField'
import {
  isLibraryMissing,
  useAureliaworks
} from 'frontend/hooks/useAureliaworks'
import ContextProvider from 'frontend/state/ContextProvider'
import type {
  AureliaworksMode,
  AureliaworksUpdate,
  AureliaworksSteamInstall
} from 'common/types/steam'

/** Aurelia's stand-in for the Steam client. */
const AureliaworksSettings = () => {
  const { t } = useTranslation()
  const { platform, showDialogModal, steam } = useContext(ContextProvider)
  const { settings, saving, save, allowGame } = useAureliaworks()
  const [installing, setInstalling] = useState(false)
  // Undefined until checked or if failed
  const [update, setUpdate] = useState<AureliaworksUpdate>()
  const [newGame, setNewGame] = useState('')

  const libraryInUse = !!settings && settings.mode !== 'off'
  useEffect(() => {
    if (!libraryInUse) return
    let active = true
    void window.api.checkAureliaworksUpdate().then((result) => {
      if (active) setUpdate(result)
    })
    return () => {
      active = false
    }
  }, [libraryInUse])

  if (!settings) {
    return <></>
  }

  // Also turns on a waiting mode
  const install = async (mode?: AureliaworksMode) => {
    setInstalling(true)
    const result = await save({ install: true, mode })
    setInstalling(false)
    if (result.release) {
      setUpdate({ latest: result.release, available: false })
    }
  }

  const changeMode = async (mode: AureliaworksMode) => {
    const result = await save({ mode }, true)
    if (!isLibraryMissing(result)) return
    showDialogModal({
      type: 'MESSAGE',
      title: t(
        'setting.aureliaworks.install-title',
        'aureliaworks is not installed'
      ),
      message: t(
        'setting.aureliaworks.install-message',
        'Install the latest aureliaworks release from GitHub to use it.'
      ),
      buttons: [
        {
          text: t('setting.aureliaworks.install', 'Install'),
          onClick: () => void install(mode)
        },
        { text: t('box.cancel', 'Cancel') }
      ]
    })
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
        value={settings.mode}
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

      {settings.mode !== 'off' && (
        <SettingRow
          label={t('setting.aureliaworks.library', 'aureliaworks library')}
          description={
            update?.available
              ? t(
                  'setting.aureliaworks.library-update',
                  'Version {{version}} is available.',
                  { version: update.latest }
                )
              : update
                ? t(
                    'setting.aureliaworks.library-current',
                    'Version {{version}} is installed.',
                    { version: update.latest }
                  )
                : t(
                    'setting.aureliaworks.library-description',
                    'Downloads the latest release from GitHub.'
                  )
          }
        >
          <Button
            variant="primary"
            icon={<Icon glyph={Upload} size="md" />}
            disabled={saving || update?.available === false}
            onClick={() => void install()}
          >
            {installing
              ? t('setting.aureliaworks.updating', 'Updating...')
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
