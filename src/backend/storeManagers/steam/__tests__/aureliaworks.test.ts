import { logWarning } from 'backend/logger'
import { runAureliaLocal } from '../aurelia'
import { isSteamRunning } from 'backend/shortcuts/nonesteamgame/steamProcess'
import {
  aureliaworksActive,
  aureliaworksArgs,
  getAureliaworksSettings,
  setAureliaworksSettings
} from '../aureliaworks'

jest.mock('../aurelia', () => ({ runAureliaLocal: jest.fn() }))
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
  aureliaworks_path: null,
  effective_path: '/config/aureliaworks',
  installed: null,
  aureliaworks_steam_install: 'in-wine',
  aureliaworks_ticket_check: true,
  aureliaworks_stats_writes: true,
  aureliaworks_cloud_write: false,
  aureliaworks_workshop_publish: false,
  aureliaworks_allowed_protected: [620]
}

beforeEach(() => jest.clearAllMocks())

describe('aureliaworksArgs', () => {
  it('passes only what changed', () => {
    expect(aureliaworksArgs({ statsWrites: true })).toEqual([
      '--stats-writes',
      'on'
    ])
    expect(aureliaworksArgs({ mode: 'auto' })).toEqual(['auto'])
    expect(aureliaworksArgs({ steamInstall: 'host' })).toEqual([
      '--steam-install',
      'host'
    ])
    expect(aureliaworksArgs({ disallow: '620' })).toEqual(['--disallow', '620'])
  })

  it('confirms only the risky changes', () => {
    expect(aureliaworksArgs({ cloudWrite: true })).toContain('--yes')
    expect(aureliaworksArgs({ allow: '620' })).toContain('--yes')
    expect(aureliaworksArgs({ cloudWrite: false })).toEqual([
      '--cloud-write',
      'off'
    ])
  })

  it('keeps an empty path', () => {
    expect(aureliaworksArgs({ path: '' })).toEqual(['--path='])
  })
})

describe('aureliaworks settings', () => {
  it('reads them from Aurelia', async () => {
    run.mockResolvedValueOnce(response)
    await expect(getAureliaworksSettings()).resolves.toEqual({
      mode: 'on',
      customPath: undefined,
      installDir: '/config/aureliaworks',
      steamInstall: 'in-wine',
      ticketCheck: true,
      statsWrites: true,
      cloudWrite: false,
      workshopPublish: false,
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
