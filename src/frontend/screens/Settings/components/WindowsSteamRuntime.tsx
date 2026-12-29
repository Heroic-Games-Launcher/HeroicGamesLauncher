import { useCallback, useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MenuItem } from '@mui/material'
import type { WineInstallation } from 'common/types'
import type { SteamWindowsRuntimeStatus } from 'common/types/steam'
import { Button, SelectField } from 'frontend/components/UI'
import ContextProvider from 'frontend/state/ContextProvider'

export default function WindowsSteamRuntime() {
  const { t } = useTranslation()
  const { platform } = useContext(ContextProvider)
  const [status, setStatus] = useState<SteamWindowsRuntimeStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [signingIn, setSigningIn] = useState(false)
  const [wines, setWines] = useState<WineInstallation[]>([])

  const refresh = useCallback(async () => {
    setStatus(await window.api.getSteamRuntimeStatus())
  }, [])

  useEffect(() => {
    if (platform === 'darwin') void refresh()
  }, [platform, refresh])

  useEffect(() => {
    if (platform !== 'darwin') return
    void window.api
      .getAlternativeWine()
      .then(setWines)
      .catch(() => setWines([]))
  }, [platform])

  useEffect(() => {
    if (
      platform !== 'darwin' ||
      !status ||
      !status.supported ||
      !status.installed ||
      status.loggedIn ||
      status.savedLogin ||
      (!status.running && !signingIn)
    ) {
      return
    }
    const timer = setInterval(() => {
      void refresh()
    }, 3000)
    return () => clearInterval(timer)
  }, [platform, status, refresh, signingIn])

  if (platform !== 'darwin') return null

  const run = async (
    action: () => Promise<{ status: 'done' | 'error'; error?: string }>,
    done: string
  ) => {
    setBusy(true)
    setError('')
    setMessage('')
    const result = await action()
    setBusy(false)
    if (result.status === 'error') {
      setError(result.error ?? '')
    } else {
      setMessage(done)
    }
    await refresh()
  }

  const install = () =>
    run(
      () => window.api.installSteamWineRuntime(),
      t(
        'setting.windowsSteamRuntime.installDone',
        'Windows Steam installed. Sign in to it before launching.'
      )
    )

  const login = async () => {
    setSigningIn(true)
    setBusy(true)
    setError('')
    setMessage(
      t('setting.windowsSteamRuntime.opening', 'Opening Windows Steam…')
    )
    try {
      const result = await window.api.loginSteamWineRuntime()
      if (result.status === 'error') {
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
      setMessage(
        running
          ? t(
              'setting.windowsSteamRuntime.loginOpened',
              'Sign in in the Windows Steam window. This page will update automatically.'
            )
          : t(
              'setting.windowsSteamRuntime.openingFailed',
              'Windows Steam did not open. Check the log and try again.'
            )
      )
      await refresh()
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : t(
              'setting.windowsSteamRuntime.openFailed',
              'Could not open Windows Steam.'
            )
      )
    } finally {
      setSigningIn(false)
      setBusy(false)
    }
  }

  const runnerOptions = wines.filter(
    (wine) =>
      wine.type !== 'toolkit' && !/game-porting-toolkit|gptk/i.test(wine.bin)
  )
  if (
    status?.runnerPath &&
    !runnerOptions.some((wine) => wine.bin === status.runnerPath)
  ) {
    runnerOptions.push({
      bin: status.runnerPath,
      name: status.runnerPath,
      type: 'wine'
    })
  }

  const setRunner = (bin: string) =>
    run(
      () => window.api.setSteamWineRunner(bin),
      t('setting.windowsSteamRuntime.runnerSaved', 'Wine version saved.')
    )

  const stop = () =>
    run(
      () => window.api.stopSteamWineRuntime(),
      t('setting.windowsSteamRuntime.stopped', 'Windows Steam stopped.')
    )

  return (
    <div className="smallInputInfo">
      <p>
        {!status
          ? t('setting.windowsSteamRuntime.checking', 'Checking…')
          : !status.supported
            ? t(
                'setting.windowsSteamRuntime.unsupported',
                'This Aurelia version does not support Windows Steam.'
              )
            : !status.installed
              ? t(
                  'setting.windowsSteamRuntime.notInstalled',
                  'Windows Steam is not installed. Install it to play Steam-DRM Windows games on macOS.'
                )
              : !status.runnerConfigured
                ? t(
                    'setting.windowsSteamRuntime.runnerMissing',
                    'Choose a Wine version for Windows Steam.'
                  )
                : !status.loggedIn && !status.savedLogin
                  ? status.running
                    ? t(
                        'setting.windowsSteamRuntime.running',
                        'Windows Steam is open. Sign in in that window.'
                      )
                    : t(
                        'setting.windowsSteamRuntime.notSignedIn',
                        'Windows Steam is installed but not signed in.'
                      )
                  : t(
                      'setting.windowsSteamRuntime.ready',
                      'Windows Steam is ready.'
                    )}
      </p>
      {status?.supported && (
        <>
          <SelectField
            htmlId="steamWineRunner"
            label={t(
              'setting.windowsSteamRuntime.wineVersion',
              'Wine version for Windows Steam'
            )}
            description={
              status.installed
                ? t(
                    'setting.windowsSteamRuntime.wineVersionInstalled',
                    'Changing this after installing Windows Steam may require reinstalling it.'
                  )
                : t(
                    'setting.windowsSteamRuntime.wineVersionDescription',
                    'Wine build used to install and run the Windows Steam client.'
                  )
            }
            value={status.runnerPath ?? ''}
            onChange={(event) => void setRunner(event.target.value)}
            disabled={busy}
          >
            <MenuItem value="">
              {t(
                'setting.windowsSteamRuntime.wineVersionAutomatic',
                'Automatic (recommended)'
              )}
            </MenuItem>
            {runnerOptions.map((wine) => (
              <MenuItem key={wine.bin} value={wine.bin}>
                {wine.name}
              </MenuItem>
            ))}
          </SelectField>
          {status.winePrefix && (
            <p>
              {t('setting.windowsSteamRuntime.prefix', 'Prefix: {{path}}', {
                path: status.winePrefix
              })}
            </p>
          )}
        </>
      )}
      {status?.supported && !status.installed && (
        <Button variant="secondary" disabled={busy} onClick={install}>
          {t('setting.windowsSteamRuntime.install', 'Install Windows Steam')}
        </Button>
      )}
      {status?.installed &&
        !status.loggedIn &&
        !status.savedLogin &&
        !status.running && (
          <Button variant="secondary" disabled={busy} onClick={login}>
            {busy
              ? t(
                  'setting.windowsSteamRuntime.opening',
                  'Opening Windows Steam…'
                )
              : t(
                  'setting.windowsSteamRuntime.signIn',
                  'Sign in to Windows Steam'
                )}
          </Button>
        )}
      {status?.running && !status.loggedIn && !status.savedLogin && (
        <p>
          {t(
            'setting.windowsSteamRuntime.blackWindow',
            'If the Steam window stays black, stop Windows Steam and try again.'
          )}
        </p>
      )}
      {status?.running && (
        <Button variant="secondary" disabled={busy} onClick={stop}>
          {t('setting.windowsSteamRuntime.stop', 'Stop Windows Steam')}
        </Button>
      )}
      {message && <p>{message}</p>}
      {error && <p className="danger">{error}</p>}
    </div>
  )
}
