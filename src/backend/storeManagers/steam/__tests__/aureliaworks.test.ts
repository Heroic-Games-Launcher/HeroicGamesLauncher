import { logWarning } from 'backend/logger'
import { runAureliaLocal } from '../aurelia'
import { isSteamRunning } from 'backend/shortcuts/nonesteamgame/steamProcess'
import {
  aureliaworksActive,
  aureliaworksArgs,
  getAureliaworksSettings,
  libraryOutdated,
  parseSums,
  setAureliaworksSettings
} from '../aureliaworks'

jest.mock('../aurelia', () => ({ runAureliaLocal: jest.fn() }))
jest.mock('backend/utils', () => ({ axiosClient: { get: jest.fn() } }))
jest.mock('backend/logger', () => ({
  logInfo: jest.fn(),
  logWarning: jest.fn(),
  LogPrefix: { Steam: 'Steam' }
}))
jest.mock('backend/constants/environment', () => ({
  isLinux: true,
  isMac: false,
  isWindows: false
}))
jest.mock('backend/shortcuts/nonesteamgame/steamProcess', () => ({
  isSteamRunning: jest.fn()
}))
jest.mock('backend/config', () => ({
  GlobalConfig: {
    get: () => ({ getSettings: () => ({ defaultSteamPath: '/steam' }) })
  }
}))

const run = jest.mocked(runAureliaLocal)

const response = {
  aureliaworks: true,
  aureliaworks_mode: 'on',
  release: null,
  aureliaworks_steam_install: 'in-wine',
  aureliaworks_allowed_protected: [620]
}

beforeEach(() => jest.clearAllMocks())

describe('aureliaworksArgs', () => {
  it('passes only what changed', () => {
    expect(aureliaworksArgs({ mode: 'auto' })).toEqual(['auto'])
    expect(aureliaworksArgs({ steamInstall: 'host' })).toEqual([
      '--steam-install',
      'host'
    ])
    expect(aureliaworksArgs({ disallow: '620' })).toEqual(['--disallow', '620'])
  })

  it('confirms only the risky change', () => {
    expect(aureliaworksArgs({ allow: '620' })).toContain('--yes')
    expect(aureliaworksArgs({ mode: 'on' })).not.toContain('--yes')
  })

  it('downloads and turns on together', () => {
    expect(aureliaworksArgs({ mode: 'on', install: true })).toEqual([
      'on',
      '--install'
    ])
  })
})

describe('aureliaworks settings', () => {
  it('reads them from Aurelia', async () => {
    run.mockResolvedValueOnce(response)
    await expect(getAureliaworksSettings()).resolves.toEqual({
      mode: 'on',
      steamInstall: 'in-wine',
      allowedGames: ['620']
    })
    expect(run).toHaveBeenCalledWith(['config', 'aureliaworks'])
  })

  it('are quietly missing in older Aurelia', async () => {
    run.mockRejectedValueOnce(
      new Error("error: unrecognized subcommand 'aureliaworks'")
    )
    await expect(getAureliaworksSettings()).resolves.toBeUndefined()
    expect(logWarning).not.toHaveBeenCalled()
  })

  it('reports the downloaded release', async () => {
    run.mockResolvedValueOnce({ ...response, release: 'v0.1.0' })
    await expect(
      setAureliaworksSettings({ install: true })
    ).resolves.toMatchObject({ release: 'v0.1.0' })
  })

  it('returns the reason of a failed change', async () => {
    run.mockRejectedValueOnce(new Error('no stand-in is installed'))
    await expect(setAureliaworksSettings({ mode: 'on' })).resolves.toEqual({
      error: 'no stand-in is installed'
    })
  })
})

describe('aureliaworksActive', () => {
  it('follows the mode and a running Steam', async () => {
    const active = async (mode: string, steam: boolean) => {
      run.mockResolvedValueOnce({ ...response, aureliaworks_mode: mode })
      jest.mocked(isSteamRunning).mockReturnValue(steam)
      return aureliaworksActive()
    }
    await expect(active('on', true)).resolves.toBe(true)
    await expect(active('off', false)).resolves.toBe(false)
    await expect(active('auto', true)).resolves.toBe(false)
    await expect(active('auto', false)).resolves.toBe(true)
  })

  it('is false in older Aurelia', async () => {
    run.mockRejectedValueOnce(new Error('unrecognized subcommand'))
    await expect(aureliaworksActive()).resolves.toBe(false)
  })
})

describe('libraryOutdated', () => {
  const sums = parseSums(
    [
      'aa  aureliaworks_linux_x86_64.so',
      'BB *aureliaworks_linux_i686.so',
      'cc  aureliaworks_windows_x86_64.dll',
      'dd  aureliaworks-host.exe',
      ''
    ].join('\n')
  )
  const wine: [string, string][] = [
    ['win64/steamclient64.dll', 'cc'],
    ['win64/aureliaworks-host.exe', 'dd']
  ]
  const linux: [string, string][] = [
    ['sdk64/steamclient.so', 'aa'],
    ['sdk32/steamclient.so', 'bb']
  ]

  it('is current when every hash matches', () => {
    expect(libraryOutdated(sums, new Map([...linux, ...wine]), true)).toBe(
      false
    )
  })

  it('ignores the Linux files on macOS', () => {
    expect(libraryOutdated(sums, new Map(wine), false)).toBe(false)
  })

  it('wants an update for missing or changed files', () => {
    expect(libraryOutdated(sums, new Map(wine), true)).toBe(true)
    const custom = new Map([...linux, ...wine])
    custom.set('sdk64/steamclient.so', 'ee')
    expect(libraryOutdated(sums, custom, true)).toBe(true)
  })
})
