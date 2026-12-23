import { useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MenuItem, SelectChangeEvent } from '@mui/material'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faApple, faLinux, faWindows } from '@fortawesome/free-brands-svg-icons'
import {
  Button,
  InfoTooltip,
  SelectField,
  SettingRow
} from 'frontend/components/UI'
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
  const [steamRunning, setSteamRunning] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [downloadsOnSwitch, setDownloadsOnSwitch] = useState(false)

  useEffect(() => {
    void window.api
      .getSteamPlatformSwitchInstall()
      .then((mode) => setDownloadsOnSwitch(mode === 'switch'))
      .catch(() => setDownloadsOnSwitch(false))
  }, [])

  const installPath = gameInfo?.install?.install_path

  useEffect(() => {
    if (window.platform !== 'darwin' || gameInfo?.runner !== 'steam') return
    const needsAttention = targets.some(
      (target) =>
        target.id === 'windows-wine' &&
        (target.missing === 'steam-wine' || target.missing === 'steam-sign-in')
    )
    if (!needsAttention) return

    let cancelled = false
    const check = async () => {
      const runtime = await window.api.getSteamRuntimeStatus()
      if (cancelled) return
      setSteamRunning(runtime.running)
      if (runtime.loggedIn || runtime.savedLogin) {
        await refresh()
      }
    }
    void check()
    const timer = setInterval(check, 3000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [gameInfo?.runner, targets, refresh])

  // Nothing to choose between
  if (isDefault || !gameInfo || targets.length < 2) {
    return <></>
  }

  const modeLabel = (target: Target) => {
    switch (target.steamMode) {
      case 'wine':
        return t('setting.steamLaunchTarget.runtime', 'Windows Steam')
      case 'host':
        return t('setting.steamLaunchTarget.host', 'Host Steam')
      case 'aureliaworks':
        return t('setting.steamLaunchTarget.aureliaworks', 'aureliaworks')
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

  const fallback = targets.find((target) => target.isDefault)
  const current = targets.find((target) => target.id === selected)

  const handleChange = async (event: SelectChangeEvent) => {
    const value = event.target.value === AUTOMATIC ? '' : event.target.value
    setError('')
    setMessage('')
    await select(value)
  }

  const download = async () => {
    if (!current) return
    setError('')
    setMessage('')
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
    if (current.missing === 'steam-wine') {
      setBusy(true)
      const result = await window.api.installSteamWineRuntime()
      setBusy(false)
      if (result.status === 'error') {
        setError(result.error ?? '')
      }
      setMessage(
        t(
          'setting.steamLaunchTarget.installDone',
          'Windows Steam installed. Sign in to it before launching.'
        )
      )
      await refresh()
    }
    if (current.missing === 'steam-sign-in') {
      setBusy(true)
      setMessage(
        t('setting.steamLaunchTarget.opening', 'Opening Windows Steam…')
      )
      const result = await window.api.loginSteamWineRuntime()
      if (result.status === 'error') {
        setBusy(false)
        setError(result.error ?? '')
        return
      }

      let running = false
      for (let attempt = 0; attempt < 20; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 1000))
        const runtime = await window.api.getSteamRuntimeStatus()
        if (runtime.running) {
          running = true
          break
        }
      }
      setBusy(false)
      setSteamRunning(running)
      setMessage(
        running
          ? t(
              'setting.steamLaunchTarget.signInOpened',
              'Sign in in the Windows Steam window. This page will update automatically.'
            )
          : t(
              'setting.steamLaunchTarget.openingFailed',
              'Windows Steam did not open. Check the log and try again.'
            )
      )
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
    current?.missing === 'steam-wine' ||
    current?.missing === 'steam-sign-in'

  const standIn = targets.some((target) => target.steamMode === 'aureliaworks')

  const info = () => (
    <ul>
      {standIn ? (
        <li>
          {t(
            'setting.steamLaunchTarget.info.aureliaworks',
            'aureliaworks: runs the game without a Steam client. It replaces Host Steam and No Steam while it is turned on in Settings → Advanced.'
          )}
        </li>
      ) : (
        <li>
          {t(
            'setting.steamLaunchTarget.info.host',
            'Host Steam: starts your installed Steam client silently in the background. Needed for online play, multiplayer and DRM.'
          )}
        </li>
      )}
      <li>
        {t(
          'setting.steamLaunchTarget.info.runtime',
          'Windows Steam: runs a separate Steam client inside Wine, for when Steam is not installed on your system.'
        )}
      </li>
      {!standIn && (
        <li>
          {t(
            'setting.steamLaunchTarget.info.none',
            'No Steam: starts the game without Steam. Online features and DRM-protected games may not work.'
          )}
        </li>
      )}
    </ul>
  )

  const label = t('setting.steamLaunchTarget.title', 'Game version to launch')

  return (
    <div className="steamLaunchTarget">
      <SettingRow
        label={label}
        labelAfter={<InfoTooltip content={info()} label={label} />}
        htmlFor="steamLaunchTarget"
        className="steamLaunchTarget__row"
      >
        <SelectField
          htmlId="steamLaunchTarget"
          extraClass="steamLaunchTarget__select"
          value={selected || AUTOMATIC}
          onChange={handleChange}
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
              </span>
            </MenuItem>
          ))}
        </SelectField>
        {canDownload &&
          !(current?.missing === 'steam-sign-in' && steamRunning) && (
            <Button
              variant="secondary"
              className="steamLaunchTarget__action"
              disabled={busy}
              onClick={download}
            >
              {busy && current?.missing === 'steam-sign-in'
                ? t(
                    'setting.steamLaunchTarget.opening',
                    'Opening Windows Steam…'
                  )
                : current?.missing === 'build'
                  ? t('setting.steamLaunchTarget.downloadBuild', 'Download')
                  : current?.missing === 'steam-sign-in'
                    ? t(
                        'setting.steamLaunchTarget.signIn',
                        'Sign in to Windows Steam'
                      )
                    : t(
                        'setting.steamLaunchTarget.installRuntime',
                        'Install Windows Steam'
                      )}
            </Button>
          )}
      </SettingRow>
      {(message ||
        error ||
        (current?.missing === 'steam-sign-in' && steamRunning) ||
        switchesPlatform ||
        (current && !current.available && !downloadsItself && fallback)) && (
        <div className="steamLaunchTarget__hints">
          {current && !current.available && !downloadsItself && fallback && (
            <span className="smallInputInfo steamLaunchTarget__label">
              {t('setting.steamLaunchTarget.fallback', 'Until then, Play uses')}{' '}
              {modeLabel(fallback)}
            </span>
          )}
          {current?.missing === 'steam-sign-in' && steamRunning && (
            <span className="smallInputInfo">
              {t(
                'setting.steamLaunchTarget.steamRunning',
                'Windows Steam is open. Sign in in that window.'
              )}
            </span>
          )}
          {message && <span className="smallInputInfo">{message}</span>}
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
        </div>
      )}
    </div>
  )
}

export default SteamLaunchTarget
