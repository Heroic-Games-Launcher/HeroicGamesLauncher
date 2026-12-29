import { GlobalConfig } from 'backend/config'
import {
  installWineVersion,
  updateWineVersionInfos
} from 'backend/wine/manager/utils'
import { getSteamRuntimeStatus, runAurelia } from '../aurelia'
import {
  cancelSteamWineStop,
  ensureSteamWineRunner,
  scheduleSteamWineStop
} from '../steam_wine_runner'

jest.mock('../aurelia', () => ({
  getSteamRuntimeStatus: jest.fn(),
  runAurelia: jest.fn()
}))

jest.mock('backend/config', () => ({
  GlobalConfig: { get: jest.fn() }
}))

jest.mock('backend/wine/manager/utils', () => ({
  installWineVersion: jest.fn(),
  updateWineVersionInfos: jest.fn()
}))

jest.mock('backend/dialog/dialog', () => ({ notify: jest.fn() }))

jest.mock('backend/logger', () => ({
  logWarning: jest.fn(),
  LogPrefix: { Steam: 'Steam' }
}))

jest.mock('i18next', () => ({ t: (key: string) => key }))

const status = {
  installed: true,
  loggedIn: true,
  savedLogin: false,
  running: false,
  supported: true,
  runnerConfigured: false,
  runnerPath: undefined
}

const wine = (name: string, type: 'wine' | 'crossover' | 'toolkit') => ({
  name,
  type,
  bin: `/wines/${name}/bin/wine`
})

const getWines = jest.fn()

beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(runAurelia).mockResolvedValue(undefined)
  jest.mocked(GlobalConfig.get).mockReturnValue({
    getAlternativeWine: getWines
  } as never)
  jest.mocked(getSteamRuntimeStatus).mockResolvedValue({ ...status })
})

describe('ensureSteamWineRunner', () => {
  it('keeps an existing non-GPTK runner', async () => {
    jest.mocked(getSteamRuntimeStatus).mockResolvedValue({
      ...status,
      runnerConfigured: true,
      runnerPath: '/wines/Wine-DXMT/bin/wine'
    })
    await ensureSteamWineRunner(false)
    expect(runAurelia).not.toHaveBeenCalled()
  })

  it('configures an installed Wine without downloading', async () => {
    getWines.mockResolvedValue([wine('Wine-11.5-DXMT', 'wine')])
    await ensureSteamWineRunner(false)
    expect(runAurelia).toHaveBeenCalledWith([
      'config',
      'steam-wine-runner',
      '/wines/Wine-11.5-DXMT/bin/wine'
    ])
    expect(installWineVersion).not.toHaveBeenCalled()
  })

  it('leaves the runner unset without downloading when not allowed', async () => {
    getWines.mockResolvedValue([])
    await ensureSteamWineRunner(false)
    expect(runAurelia).not.toHaveBeenCalled()
    expect(installWineVersion).not.toHaveBeenCalled()
  })

  it('downloads Wine Staging when no Wine is installed', async () => {
    getWines
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([wine('Wine-11.5-DXMT', 'wine')])
    jest.mocked(updateWineVersionInfos).mockResolvedValue([
      {
        version: 'Wine-Staging-macOS-latest',
        type: 'Wine-Staging-macOS',
        date: '2026-12-01',
        download: 'https://example.test/wine.tar.xz',
        downsize: 1,
        disksize: 0,
        checksum: '',
        isInstalled: false,
        hasUpdate: false,
        installDir: '',
        release_notes_link: ''
      }
    ])
    jest.mocked(installWineVersion).mockResolvedValue('success')

    await ensureSteamWineRunner(true)

    expect(installWineVersion).toHaveBeenCalled()
    expect(runAurelia).toHaveBeenCalledWith([
      'config',
      'steam-wine-runner',
      '/wines/Wine-11.5-DXMT/bin/wine'
    ])
  })
})

describe('Steam-Wine exit', () => {
  beforeEach(() => {
    jest.useFakeTimers()
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('stops Steam after the game exits', async () => {
    scheduleSteamWineStop(() => false)
    jest.advanceTimersByTime(10_000)
    await Promise.resolve()
    expect(runAurelia).toHaveBeenCalledWith(['steam-wine', 'stop'])
  })

  it('keeps Steam while another game is running', async () => {
    scheduleSteamWineStop(() => true)
    jest.advanceTimersByTime(10_000)
    await Promise.resolve()
    expect(runAurelia).not.toHaveBeenCalled()
  })

  it('cancels the pending stop when a new game starts', async () => {
    scheduleSteamWineStop(() => false)
    cancelSteamWineStop()
    jest.advanceTimersByTime(10_000)
    await Promise.resolve()
    expect(runAurelia).not.toHaveBeenCalled()
  })
})
