import { useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MenuItem } from '@mui/material'
import { Plus } from 'lucide-react'
import {
  Button,
  Icon,
  PathSelectionBox,
  SelectField,
  SettingRow,
  ToggleSwitch
} from 'frontend/components/UI'
import TextInputWithIconField from 'frontend/components/UI/TextInputWithIconField'
import useSetting from 'frontend/hooks/useSetting'
import ContextProvider from 'frontend/state/ContextProvider'
import type {
  AureliaworksChange,
  AureliaworksMode,
  AureliaworksSettings as Settings,
  AureliaworksSteamInstall
} from 'common/types/steam'

/** Aurelia's stand-in for the Steam client. */
const AureliaworksSettings = () => {
  const { t } = useTranslation()
  const { platform, showDialogModal, steam } = useContext(ContextProvider)
  const [altAureliaBin] = useSetting('altAureliaBin', '')
  // Undefined: Aurelia lacks aureliaworks
  const [settings, setSettings] = useState<Settings>()
  const [saving, setSaving] = useState(false)
  // Library picked in this session
  const [source, setSource] = useState('')
  const [newGame, setNewGame] = useState('')

  useEffect(() => {
    let active = true
    void window.api.getAureliaworksSettings().then((result) => {
      if (active) setSettings(result)
    })
    return () => {
      active = false
    }
  }, [altAureliaBin])

  if (!settings) {
    return <></>
  }

  const save = async (change: AureliaworksChange) => {
    setSaving(true)
    try {
      const result = await window.api.setAureliaworksSettings(change)
      if (result.settings) {
        setSettings(result.settings)
        return true
      }
      showDialogModal({
        type: 'ERROR',
        title: t(
          'setting.aureliaworks.error',
          'Could not change the aureliaworks settings'
        ),
        message: result.error?.includes('no stand-in is installed')
          ? t(
              'setting.aureliaworks.not-installed',
              'No aureliaworks library is installed. Choose one below first.'
            )
          : result.error
      })
      return false
    } finally {
      setSaving(false)
    }
  }

  const confirm = (title: string, message: string, onConfirm: () => void) =>
    showDialogModal({
      type: 'MESSAGE',
      title,
      message,
      buttons: [
        {
          text: t('setting.aureliaworks.confirm', 'Allow'),
          onClick: onConfirm
        },
        { text: t('box.cancel', 'Cancel') }
      ]
    })

  const shownPath = source || settings.customPath || ''

  const changePath = async (path: string) => {
    // Blur also reports unchanged paths
    if (path === shownPath) return
    setSource(path)
    if (!path && !settings.customPath) return
    if (!(await save({ path }))) setSource('')
  }

  const toggleCloudWrite = () => {
    if (settings.cloudWrite) {
      void save({ cloudWrite: false })
      return
    }
    confirm(
      t(
        'setting.aureliaworks.cloud-write-confirm-title',
        'Let games write to Steam Cloud?'
      ),
      t(
        'setting.aureliaworks.cloud-write-confirm',
        'A game that writes a broken save can spread it to all your devices.'
      ),
      () => void save({ cloudWrite: true })
    )
  }

  const gameName = (appId: string) =>
    steam.library.find((game) => game.app_name === appId)?.title

  const appId = newGame.trim()
  const canAllow =
    /^[1-9]\d{0,9}$/.test(appId) && !settings.allowedGames.includes(appId)

  const allowGame = () => {
    if (!canAllow) return
    confirm(
      t(
        'setting.aureliaworks.allow-confirm-title',
        'Use aureliaworks with anti-cheat in {{game}}?',
        {
          game: gameName(appId) ?? appId,
          interpolation: { escapeValue: false }
        }
      ),
      t(
        'setting.aureliaworks.allow-confirm',
        'Anti-cheat may ban your Steam account, because the game does not run with the real Steam client. Multiplayer is not expected to work.'
      ),
      () =>
        void save({ allow: appId }).then((saved) => {
          if (saved) setNewGame('')
        })
    )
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
          void save({ mode: event.target.value as AureliaworksMode })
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

          <ToggleSwitch
            htmlId="aureliaworksTicketCheck"
            value={settings.ticketCheck}
            disabled={saving}
            handleChange={() =>
              void save({ ticketCheck: !settings.ticketCheck })
            }
            title={t(
              'setting.aureliaworks.ticket-check',
              'Check ownership with Steam before launching'
            )}
            description={t(
              'setting.aureliaworks.ticket-check-description',
              'Do not start a game if Steam gives no ownership ticket for it.'
            )}
          />

          <ToggleSwitch
            htmlId="aureliaworksStatsWrites"
            value={settings.statsWrites}
            disabled={saving}
            handleChange={() =>
              void save({ statsWrites: !settings.statsWrites })
            }
            title={t(
              'setting.aureliaworks.stats-writes',
              'Save stats, achievements and leaderboard scores'
            )}
            description={t(
              'setting.aureliaworks.stats-writes-description',
              'Games can change these on your Steam account. When off, they can only read them.'
            )}
          />

          <ToggleSwitch
            htmlId="aureliaworksCloudWrite"
            value={settings.cloudWrite}
            disabled={saving}
            handleChange={toggleCloudWrite}
            title={t(
              'setting.aureliaworks.cloud-write',
              'Let games write to Steam Cloud'
            )}
            description={t(
              'setting.aureliaworks.cloud-write-description',
              'Games can save and delete their own Steam Cloud files. When off, they can only read them.'
            )}
          />

          <ToggleSwitch
            htmlId="aureliaworksWorkshopPublish"
            value={settings.workshopPublish}
            disabled={saving}
            handleChange={() =>
              void save({ workshopPublish: !settings.workshopPublish })
            }
            title={t(
              'setting.aureliaworks.workshop-publish',
              'Let games publish to the Steam Workshop'
            )}
            description={t(
              'setting.aureliaworks.workshop-publish-description',
              'Games can create and change Workshop items on your Steam account.'
            )}
          />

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
              if (event.key === 'Enter') allowGame()
            }}
            icon={<Icon glyph={Plus} size="md" />}
            onIconClick={allowGame}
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
