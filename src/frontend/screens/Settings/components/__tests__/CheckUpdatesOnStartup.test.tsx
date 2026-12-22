/**
 * @jest-environment jsdom
 */
import { useState } from 'react'
import '@testing-library/jest-dom'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { AppSettings } from 'common/types'
import SettingsContext from 'frontend/screens/Settings/SettingsContext'
import type { SettingsContextType } from 'frontend/types'
import CheckUpdatesOnStartup from '../CheckUpdatesOnStartup'

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => fallback ?? key
  })
}))

type Overrides = Partial<
  Pick<AppSettings, 'checkForUpdatesOnStartup' | 'showBetaReleases'>
>

const api = {
  showUpdateSetting: jest.fn(),
  requestAppSettings: jest.fn()
}

function SettingsHarness({
  initial,
  onSet,
  log
}: {
  initial?: Overrides
  onSet?: (key: keyof AppSettings, value: unknown) => void
  log?: string[]
}) {
  const [settings, setSettings] = useState<Overrides>({
    checkForUpdatesOnStartup: true,
    showBetaReleases: false,
    ...initial
  })

  const value: SettingsContextType = {
    getSetting: ((key: keyof AppSettings, fallback: unknown) =>
      key in settings
        ? (settings as Record<string, unknown>)[key]
        : fallback) as SettingsContextType['getSetting'],
    setSetting: ((key: keyof AppSettings, val: unknown) => {
      log?.push(`set:${key}`)
      setSettings((prev) => ({ ...prev, [key]: val }))
      onSet?.(key, val)
    }) as SettingsContextType['setSetting'],
    config: {},
    isDefault: false,
    appName: 'default',
    isMacNative: false,
    isLinuxNative: false
  }

  return (
    <SettingsContext.Provider value={value}>
      <CheckUpdatesOnStartup />
    </SettingsContext.Provider>
  )
}

describe('CheckUpdatesOnStartup', () => {
  beforeEach(() => {
    api.showUpdateSetting.mockResolvedValue(true)
    api.requestAppSettings.mockResolvedValue({})
    Object.defineProperty(window, 'api', {
      configurable: true,
      value: api
    })
  })

  it('shows the beta releases toggle below the main one and off by default', async () => {
    render(<SettingsHarness />)

    const main = await screen.findByRole('checkbox', {
      name: 'Check for Heroic updates on startup'
    })
    const beta = screen.getByRole('checkbox', { name: 'Show beta releases' })
    expect(main).toBeChecked()
    expect(beta).not.toBeChecked()
    expect(
      screen.getByText('Also include beta versions when checking for updates')
    ).toBeInTheDocument()
  })

  it('hides the beta toggle when the main setting is off and preserves its value', async () => {
    const onSet = jest.fn()
    render(<SettingsHarness onSet={onSet} />)

    const beta = await screen.findByRole('checkbox', {
      name: 'Show beta releases'
    })
    fireEvent.click(beta)
    expect(onSet).toHaveBeenCalledWith('showBetaReleases', true)
    expect(
      screen.getByRole('checkbox', { name: 'Show beta releases' })
    ).toBeChecked()

    const main = screen.getByRole('checkbox', {
      name: 'Check for Heroic updates on startup'
    })
    fireEvent.click(main)
    expect(
      screen.queryByRole('checkbox', { name: 'Show beta releases' })
    ).not.toBeInTheDocument()
    expect(onSet).not.toHaveBeenCalledWith('showBetaReleases', false)

    fireEvent.click(main)
    expect(
      screen.getByRole('checkbox', { name: 'Show beta releases' })
    ).toBeChecked()
  })

  it('hides both settings on Flatpak where the update setting is unavailable', async () => {
    api.showUpdateSetting.mockResolvedValue(false)

    render(<SettingsHarness />)

    await waitFor(() =>
      expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    )
  })

  it('waits for app settings before dispatching the sidebar refresh event', async () => {
    let resolveSettings!: (value: unknown) => void
    api.requestAppSettings.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveSettings = resolve
        })
    )
    const log: string[] = []
    const onChanged = jest.fn(() => log.push('event'))
    window.addEventListener('heroic-update-settings-changed', onChanged)

    render(
      <SettingsHarness
        onSet={(_key, value) => log.push(`set-called:${String(value)}`)}
      />
    )

    api.requestAppSettings.mockImplementation(() => {
      log.push('request-settings')
      return new Promise((resolve) => {
        resolveSettings = resolve
      })
    })

    fireEvent.click(
      await screen.findByRole('checkbox', { name: 'Show beta releases' })
    )

    expect(log).toEqual(['set-called:true', 'request-settings'])
    expect(onChanged).not.toHaveBeenCalled()

    await act(async () => {
      resolveSettings({})
    })

    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1))
    expect(log).toEqual(['set-called:true', 'request-settings', 'event'])

    fireEvent.click(
      screen.getByRole('checkbox', {
        name: 'Check for Heroic updates on startup'
      })
    )
    expect(
      screen.queryByRole('checkbox', { name: 'Show beta releases' })
    ).not.toBeInTheDocument()
    await waitFor(() => expect(api.requestAppSettings).toHaveBeenCalledTimes(2))
    window.removeEventListener('heroic-update-settings-changed', onChanged)
  })
})
