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
  installDir: '/config/aureliaworks',
  steamInstall: 'auto',
  ticketCheck: true,
  statsWrites: false,
  cloudWrite: false,
  workshopPublish: false,
  allowedGames: []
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

const toggle = (name: string) => screen.getByRole('checkbox', { name })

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

  it('shows only mode and library while off', async () => {
    await show({ ...settings, mode: 'off' })
    expect(document.getElementById('aureliaworksPath')).not.toBeNull()
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
  })

  it('saves stats writes directly', async () => {
    api.setAureliaworksSettings.mockResolvedValue({
      settings: { ...settings, statsWrites: true }
    })
    await show(settings)
    const name = 'Save stats, achievements and leaderboard scores'
    await act(async () => {
      fireEvent.click(toggle(name))
      await Promise.resolve()
    })
    expect(api.setAureliaworksSettings).toHaveBeenCalledWith({
      statsWrites: true
    })
    expect((toggle(name) as HTMLInputElement).checked).toBe(true)
  })

  it('asks before allowing Cloud writes', async () => {
    await show(settings)
    fireEvent.click(toggle('Let games write to Steam Cloud'))
    expect(api.setAureliaworksSettings).not.toHaveBeenCalled()
    const [dialog] = mockShowDialog.mock.calls[0]
    await act(async () => {
      dialog.buttons?.[0].onClick?.()
      await Promise.resolve()
    })
    expect(api.setAureliaworksSettings).toHaveBeenCalledWith({
      cloudWrite: true
    })
  })

  it('installs a picked library once', async () => {
    await show(settings)
    const input = document.getElementById('aureliaworksPath')!
    fireEvent.blur(input)
    expect(api.setAureliaworksSettings).not.toHaveBeenCalled()
    for (let i = 0; i < 2; i++) {
      await act(async () => {
        fireEvent.input(input, { target: { value: '/lib/steamclient.so' } })
        fireEvent.blur(input)
        await Promise.resolve()
      })
    }
    expect(api.setAureliaworksSettings).toHaveBeenCalledTimes(1)
    expect(api.setAureliaworksSettings).toHaveBeenCalledWith({
      path: '/lib/steamclient.so'
    })
  })

  it('shows why a change failed', async () => {
    api.setAureliaworksSettings.mockResolvedValue({ error: 'not installed' })
    await show(settings)
    await act(async () => {
      fireEvent.click(toggle('Let games publish to the Steam Workshop'))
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
