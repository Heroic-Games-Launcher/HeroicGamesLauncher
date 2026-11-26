import { useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MenuItem, SelectChangeEvent } from '@mui/material'
import DownIcon from 'frontend/assets/down-icon.svg?react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faApple, faLinux, faWindows } from '@fortawesome/free-brands-svg-icons'
import { SelectField } from 'frontend/components/UI'
import SettingsContext from '../SettingsContext'
import type { InstallPlatform } from 'common/types'
import type { SteamLaunchTarget as Target } from 'common/types/steam'
import type { SteamLaunchTargetsState } from 'frontend/hooks/useSteamLaunchTargets'
import './SteamLaunchTarget.css'

// MUI hides empty-string values
const AUTOMATIC = 'automatic'

interface Props {
  // From useSteamLaunchTargets
  state: SteamLaunchTargetsState
}

const SteamLaunchTarget = ({ state }: Props) => {
  const { t } = useTranslation()
  const { appName, isDefault, gameInfo } = useContext(SettingsContext)
  const { targets, selected, select, refresh, pinsPlatform } = state

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [downloadsOnSwitch, setDownloadsOnSwitch] = useState(false)

  useEffect(() => {
    void window.api
      .getSteamPlatformSwitchInstall()
      .then((mode) => setDownloadsOnSwitch(mode === 'switch'))
      .catch(() => setDownloadsOnSwitch(false))
  }, [])

  const installPath = gameInfo?.install?.install_path

  // Nothing to choose between
  if (isDefault || !gameInfo || targets.length < 2) {
    return <></>
  }

  const modeLabel = (target: Target) => {
    switch (target.steamMode) {
      case 'runtime':
        return t('setting.steamLaunchTarget.runtime', 'In-Wine Steam runtime')
      case 'host':
        return t('setting.steamLaunchTarget.host', 'Host Steam')
      case 'none':
        return t('setting.steamLaunchTarget.none', 'No Steam')
      default:
        return t('setting.steamLaunchTarget.native', 'Native')
    }
  }

  const labelFor = (target: Target) => {
    const platformName =
      target.platform === 'linux'
        ? 'Linux'
        : target.platform === 'macos'
          ? 'macOS'
          : 'Windows'
    const platformIcon =
      target.platform === 'linux'
        ? faLinux
        : target.platform === 'macos'
          ? faApple
          : faWindows
    return (
      <span className="steamLaunchTarget__label">
        <FontAwesomeIcon
          icon={platformIcon}
          title={platformName}
          aria-label={platformName}
        />
        {modeLabel(target)}
      </span>
    )
  }

  const installPlatformFor = (platform: Target['platform']): InstallPlatform =>
    platform === 'linux' ? 'linux' : platform === 'macos' ? 'Mac' : 'Windows'

  const missingLabel = (target: Target) => {
    switch (target.missing) {
      case 'build':
        return t('setting.steamLaunchTarget.missingBuild', 'not downloaded')
      case 'steam-runtime':
        return t(
          'setting.steamLaunchTarget.missingRuntime',
          'Steam runtime not installed'
        )
      default:
        return ''
    }
  }

  const fallback = targets.find((target) => target.isDefault)
  const current = targets.find((target) => target.id === selected)

  const handleChange = async (event: SelectChangeEvent) => {
    const value = event.target.value === AUTOMATIC ? '' : event.target.value
    setError('')
    await select(value)
  }

  const download = async () => {
    if (!current) return
    setError('')
    if (current.missing === 'build' && installPath) {
      // Queued like any other download
      await window.api.install({
        appName,
        runner: 'steam',
        path: installPath,
        platformToInstall: installPlatformFor(current.platform),
        gameInfo,
        installDlcs: [],
        sdlList: [],
        installLanguage: 'en-US'
      })
      return
    }
    if (current.missing === 'steam-runtime') {
      setBusy(true)
      const result = await window.api.installSteamWineRuntime()
      setBusy(false)
      if (result.status === 'error') {
        setError(result.error ?? '')
      }
      await refresh()
    }
  }

  // Only one platform's files stay installed
  const switchesPlatform =
    new Set(targets.map((target) => target.platform)).size > 1

  // Pinned builds download on switch/play
  const downloadsItself = pinsPlatform && current?.missing === 'build'

  const canDownload =
    (current?.missing === 'build' && !downloadsItself) ||
    current?.missing === 'steam-runtime'

  return (
    <SelectField
      htmlId="steamLaunchTarget"
      label={t('setting.steamLaunchTarget.title', 'Game version to launch')}
      info={
        <ul>
          <li>
            {t(
              'setting.steamLaunchTarget.info.host',
              'Host Steam: starts your installed Steam client silently in the background. Needed for online play, multiplayer and DRM.'
            )}
          </li>
          <li>
            {t(
              'setting.steamLaunchTarget.info.runtime',
              'In-Wine Steam runtime: runs a separate Steam client inside Wine, for when Steam is not installed on your system.'
            )}
          </li>
          <li>
            {t(
              'setting.steamLaunchTarget.info.none',
              'No Steam: starts the game without Steam. Online features and DRM-protected games may not work.'
            )}
          </li>
        </ul>
      }
      value={selected || AUTOMATIC}
      onChange={handleChange}
      afterSelect={
        <>
          {canDownload && (
            <button
              className="button is-primary"
              disabled={busy}
              onClick={download}
            >
              {current?.missing === 'build'
                ? t('setting.steamLaunchTarget.downloadBuild', 'Download')
                : t(
                    'setting.steamLaunchTarget.installRuntime',
                    'Install Steam runtime'
                  )}
            </button>
          )}
          {current && !current.available && !downloadsItself && fallback && (
            <span className="smallInputInfo steamLaunchTarget__label">
              {t('setting.steamLaunchTarget.fallback', 'Until then, Play uses')}
              {labelFor(fallback)}
            </span>
          )}
          {error && <span className="smallInputInfo danger">{error}</span>}
          {switchesPlatform && (
            <span className="smallInputInfo">
              {downloadsOnSwitch
                ? t(
                    'setting.steamLaunchTarget.platformSwitchNoteNow',
                    'Switching platform downloads it when you close the settings.'
                  )
                : t(
                    'setting.steamLaunchTarget.platformSwitchNote',
                    'Switching platform downloads it on next launch.'
                  )}
            </span>
          )}
        </>
      }
    >
      <MenuItem value={AUTOMATIC}>
        <span className="steamLaunchTarget__label">
          {t('setting.steamLaunchTarget.automatic', 'Automatic')}
          {fallback && <>({labelFor(fallback)})</>}
        </span>
      </MenuItem>
      {targets.map((target) => (
        <MenuItem key={target.id} value={target.id}>
          <span className="steamLaunchTarget__option">
            {labelFor(target)}
            {target.missing && (
              <span
                className="steamLaunchTarget__missing"
                title={missingLabel(target)}
                aria-label={missingLabel(target)}
              >
                <DownIcon />
              </span>
            )}
          </span>
        </MenuItem>
      ))}
    </SelectField>
  )
}

export default SteamLaunchTarget
