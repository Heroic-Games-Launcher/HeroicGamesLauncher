import { useCallback, useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { SteamWindowsRuntimeStatus } from 'common/types/steam'
import { Button } from 'frontend/components/UI'
import ContextProvider from 'frontend/state/ContextProvider'

export default function WindowsSteamRuntime() {
  const { t } = useTranslation()
  const { platform } = useContext(ContextProvider)
  const [status, setStatus] = useState<SteamWindowsRuntimeStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [signingIn, setSigningIn] = useState(false)

  const refresh = useCallback(async () => {
    setStatus(await window.api.getSteamRuntimeStatus())
  }, [])

  useEffect(() => {
    if (platform === 'darwin') void refresh()
  }, [platform, refresh])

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

  return (
    <div className="smallInputInfo">
      <p>
        {!status
          ? t('setting.windowsSteamRuntime.checking', 'Checking…')
          : !status.supported
            ? t(
                'setting.windowsSteamRuntime.unsupported',
                'This Aurelia version does not support the Windows Steam runtime.'
              )
            : !status.installed
              ? t(
                  'setting.windowsSteamRuntime.notInstalled',
                  'Windows Steam is not installed. Install it to play Steam-DRM Windows games on macOS.'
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
                    'Windows Steam runtime is ready.'
                  )}
      </p>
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
      {message && <p>{message}</p>}
      {error && <p className="danger">{error}</p>}
    </div>
  )
}
