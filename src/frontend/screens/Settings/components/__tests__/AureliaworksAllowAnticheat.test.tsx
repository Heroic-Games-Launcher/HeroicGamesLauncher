/**
 * @jest-environment jsdom
 */
import { act, fireEvent, render } from '@testing-library/react'
import type { DialogModalOptions, SettingsContextType } from 'frontend/types'
import type { AureliaworksSettings } from 'common/types/steam'
import SettingsContext from '../../SettingsContext'
import AureliaworksAllowAnticheat from '../AureliaworksAllowAnticheat'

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
    showDialogModal: (options: DialogModalOptions) => mockShowDialog(options)
  })
})

const settings: AureliaworksSettings = {
  mode: 'on',
  steamInstall: 'auto',
  allowedGames: [],
  update: {}
}

const api = {
  getAureliaworksSettings: jest.fn(),
  setAureliaworksSettings: jest.fn()
}

const toggle = () => document.getElementById('aureliaworksAllowAnticheat')

async function show(
  initial: AureliaworksSettings,
  context: Partial<SettingsContextType> = {}
) {
  api.getAureliaworksSettings.mockResolvedValue(initial)
  const value: SettingsContextType = {
    getSetting: (key, fallback) => fallback,
    setSetting: () => null,
    config: {},
    isDefault: false,
    appName: '730',
    runner: 'steam',
    gameInfo: undefined,
    isMacNative: false,
    isLinuxNative: false,
    ...context
  }
  await act(async () => {
    render(
      <SettingsContext.Provider value={value}>
        <AureliaworksAllowAnticheat />
      </SettingsContext.Provider>
    )
    await Promise.resolve()
  })
}

beforeEach(() => {
  jest.resetAllMocks()
  api.setAureliaworksSettings.mockResolvedValue({ settings })
  Object.defineProperty(window, 'api', { configurable: true, value: api })
})

describe('AureliaworksAllowAnticheat', () => {
  it('only shows for single Steam games', async () => {
    await show(settings, { runner: 'gog' })
    await show(settings, { isDefault: true })
    expect(toggle()).toBeNull()
    expect(api.getAureliaworksSettings).not.toHaveBeenCalled()
  })

  it('hides while aureliaworks is off', async () => {
    await show({ ...settings, mode: 'off' })
    expect(toggle()).toBeNull()
  })

  it('asks before allowing this game', async () => {
    await show(settings)
    fireEvent.click(toggle()!)
    expect(api.setAureliaworksSettings).not.toHaveBeenCalled()
    const [dialog] = mockShowDialog.mock.calls[0]
    await act(async () => {
      dialog.buttons?.[0].onClick?.()
      await Promise.resolve()
    })
    expect(api.setAureliaworksSettings).toHaveBeenCalledWith({ allow: '730' })
  })

  it('disallows without asking, even while off', async () => {
    await show({ ...settings, mode: 'off', allowedGames: ['730'] })
    await act(async () => {
      fireEvent.click(toggle()!)
      await Promise.resolve()
    })
    expect(mockShowDialog).not.toHaveBeenCalled()
    expect(api.setAureliaworksSettings).toHaveBeenCalledWith({
      disallow: '730'
    })
  })
})
