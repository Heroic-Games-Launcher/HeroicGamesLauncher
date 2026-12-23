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
  installed_release: 'v0.1.0',
  latest_release: 'v0.2.0',
  update_available: true,
  update_check_error: null,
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
      allowedGames: ['620'],
      update: { installed: 'v0.1.0', latest: 'v0.2.0', available: true }
    })
    expect(run).toHaveBeenCalledWith(['config', 'aureliaworks'])
  })

  it('leave out what Aurelia could not tell', async () => {
    run.mockResolvedValueOnce({
      ...response,
      installed_release: null,
      latest_release: null,
      update_available: null,
      update_check_error: 'GitHub did not answer'
    })
    await expect(getAureliaworksSettings()).resolves.toMatchObject({
      update: { installed: undefined, latest: undefined, available: undefined }
    })
    expect(logWarning).toHaveBeenCalledWith(
      ['Unable to check for an aureliaworks update', 'GitHub did not answer'],
      'Steam'
    )
  })

  it('are quietly missing in older Aurelia', async () => {
    run.mockRejectedValueOnce(
      new Error("error: unrecognized subcommand 'aureliaworks'")
    )
    await expect(getAureliaworksSettings()).resolves.toBeUndefined()
    expect(logWarning).not.toHaveBeenCalled()
  })

  it('reports the downloaded release', async () => {
    run.mockResolvedValueOnce({
      ...response,
      installed_release: 'v0.2.0',
      update_available: false
    })
    await expect(
      setAureliaworksSettings({ install: true })
    ).resolves.toMatchObject({
      settings: { update: { installed: 'v0.2.0', available: false } }
    })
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
