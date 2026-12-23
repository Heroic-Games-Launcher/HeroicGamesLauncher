/**
 * @jest-environment jsdom
 */
import { act, fireEvent, render, screen } from '@testing-library/react'
import type { DialogModalOptions } from 'frontend/types'
import type { AureliaworksSettings as Settings } from 'common/types/steam'
import AureliaworksSettings from '../AureliaworksSettings'

const mockShowDialog = jest.fn<void, [DialogModalOptions]>()

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => fallback ?? key
  })
}))

jest.mock('frontend/hooks/useSetting', () => ({
  __esModule: true,
  default: () => ['', jest.fn()]
}))

jest.mock('frontend/state/ContextProvider', () => {
  const React = jest.requireActual<typeof import('react')>('react')
  return React.createContext({
    platform: 'linux',
    steam: { library: [{ app_name: '620', title: 'Portal 2' }] },
    showDialogModal: (options: DialogModalOptions) => mockShowDialog(options)
  })
})

const settings: Settings = {
  mode: 'on',
  steamInstall: 'auto',
  allowedGames: [],
  update: {}
}

const api = {
  getAureliaworksSettings: jest.fn(),
  setAureliaworksSettings: jest.fn()
}

async function show(initial?: Settings) {
  api.getAureliaworksSettings.mockResolvedValue(initial)
  await act(async () => {
    render(<AureliaworksSettings />)
    await Promise.resolve()
  })
}

beforeEach(() => {
  jest.resetAllMocks()
  api.setAureliaworksSettings.mockResolvedValue({ settings })
  Object.defineProperty(window, 'api', { configurable: true, value: api })
})

describe('AureliaworksSettings', () => {
  it('stays hidden without aureliaworks support', async () => {
    await show(undefined)
    expect(document.body.textContent).toBe('')
  })

  it('shows only the mode while off', async () => {
    await show({ ...settings, mode: 'off' })
    expect(document.getElementById('aureliaworksMode')).not.toBeNull()
    expect(screen.queryByRole('button', { name: 'Update' })).toBeNull()
    expect(document.getElementById('aureliaworksAllowGame')).toBeNull()
  })

  it('asks for a missing library, then turns on', async () => {
    await show({ ...settings, mode: 'off' })
    api.setAureliaworksSettings.mockResolvedValueOnce({
      error: 'no stand-in is installed in /config/aureliaworks'
    })
    fireEvent.mouseDown(screen.getByRole('combobox'))
    await act(async () => {
      fireEvent.click(screen.getByRole('option', { name: 'Always' }))
      await Promise.resolve()
    })
    const [dialog] = mockShowDialog.mock.calls[0]
    expect(dialog.type).toBe('MESSAGE')
    expect(dialog.buttons?.[0].text).toBe('Install')
    await act(async () => {
      dialog.buttons?.[0].onClick?.()
      await Promise.resolve()
    })
    expect(api.setAureliaworksSettings).toHaveBeenLastCalledWith({
      install: true,
      mode: 'on'
    })
    expect(document.getElementById('aureliaworksAllowGame')).not.toBeNull()
  })

  it('asks before allowing an anti-cheat game', async () => {
    await show(settings)
    const input = document.getElementById('aureliaworksAllowGame')!
    fireEvent.input(input, { target: { value: '620' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(api.setAureliaworksSettings).not.toHaveBeenCalled()
    const [dialog] = mockShowDialog.mock.calls[0]
    await act(async () => {
      dialog.buttons?.[0].onClick?.()
      await Promise.resolve()
    })
    expect(api.setAureliaworksSettings).toHaveBeenCalledWith({ allow: '620' })
  })

  it('greys out Update when up to date', async () => {
    await show({
      ...settings,
      update: { installed: 'v0.1.0', latest: 'v0.1.0', available: false }
    })
    expect(
      screen.getByRole('button', { name: 'Update' }).hasAttribute('disabled')
    ).toBe(true)
    expect(screen.getByText('Version {{version}} is installed.')).toBeTruthy()
  })

  it('updates the library without changing the mode', async () => {
    await show({
      ...settings,
      update: { installed: 'v0.1.0', latest: 'v0.2.0', available: true }
    })
    expect(screen.getByText('Version {{version}} is available.')).toBeTruthy()
    api.setAureliaworksSettings.mockResolvedValueOnce({
      settings: {
        ...settings,
        update: { installed: 'v0.2.0', latest: 'v0.2.0', available: false }
      }
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Update' }))
      await Promise.resolve()
    })
    expect(api.setAureliaworksSettings).toHaveBeenCalledWith({
      install: true,
      mode: undefined
    })
    expect(mockShowDialog).not.toHaveBeenCalled()
    expect(
      screen.getByRole('button', { name: 'Update' }).hasAttribute('disabled')
    ).toBe(true)
  })

  it('shows why a change failed', async () => {
    api.setAureliaworksSettings.mockResolvedValue({ error: 'not installed' })
    await show({ ...settings, allowedGames: ['620'] })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
      await Promise.resolve()
    })
    expect(mockShowDialog).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'ERROR', message: 'not installed' })
    )
  })

  it('lists allowed games by name and removes them', async () => {
    await show({ ...settings, allowedGames: ['620'] })
    expect(screen.getByText('Portal 2')).toBeTruthy()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
      await Promise.resolve()
    })
    expect(api.setAureliaworksSettings).toHaveBeenCalledWith({
      disallow: '620'
    })
  })
})
