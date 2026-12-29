import { AureliaError } from '../aurelia'
import {
  isDuplicateInstallError,
  isSteamRunningError,
  notifySteamBlocked,
  pickLaunchTarget,
  reportSteamRunning,
  withoutPlatformFlag
} from '../utils'
import { notify, showDialogBoxModalAuto } from 'backend/dialog/dialog'

jest.mock('backend/config')
jest.mock('backend/launcher', () => ({ callRunner: jest.fn() }))
jest.mock('backend/utils', () => ({
  getAureliaBin: () => ({ dir: '', bin: 'aurelia' })
}))
jest.mock('backend/logger', () => ({
  logError: jest.fn(),
  logInfo: jest.fn(),
  logWarning: jest.fn(),
  LogPrefix: { Steam: 'Steam' }
}))
jest.mock('backend/constants/paths', () => ({ appFolder: '/tmp/heroic' }))
jest.mock('backend/ipc', () => ({ sendFrontendMessage: jest.fn() }))
jest.mock('backend/dialog/dialog', () => ({
  notify: jest.fn(),
  showDialogBoxModalAuto: jest.fn()
}))

// Aurelia v0.2.5 refusal text.
const REFUSAL =
  'Steam is running. Close it first, or re-run with --restart-steam to have ' +
  'Aurelia stop and restart it around the change.'

describe('isSteamRunningError', () => {
  it('matches the refusal as an AureliaError', () => {
    expect(isSteamRunningError(new AureliaError(REFUSAL))).toBe(true)
  })

  it('matches the refusal inside raw output', () => {
    expect(isSteamRunningError(`{"error":"${REFUSAL}"}`)).toBe(true)
  })

  it('ignores other failures', () => {
    expect(isSteamRunningError(new AureliaError('disk full'))).toBe(false)
  })
})

describe('isDuplicateInstallError', () => {
  it('matches the typed kind', () => {
    expect(isDuplicateInstallError('anything', 'already_installed')).toBe(true)
  })

  it('falls back to the text', () => {
    expect(
      isDuplicateInstallError(
        'app 7 is already installed in /mnt/games. Re-run with --unify'
      )
    ).toBe(true)
  })

  it('ignores other failures', () => {
    expect(isDuplicateInstallError('disk full', 'disk_full')).toBe(false)
  })
})

describe('reportSteamRunning', () => {
  beforeEach(() => jest.mocked(showDialogBoxModalAuto).mockClear())

  it('shows a dialog for the refusal', () => {
    reportSteamRunning(new AureliaError(REFUSAL))
    expect(showDialogBoxModalAuto).toHaveBeenCalledTimes(1)
  })

  it('stays quiet for other failures', () => {
    reportSteamRunning(new Error('network down'))
    expect(showDialogBoxModalAuto).not.toHaveBeenCalled()
  })
})

describe('notifySteamBlocked', () => {
  beforeEach(() => jest.mocked(notify).mockClear())

  it.each(['steam_downloading', 'steam_running'])('notifies for %s', (kind) => {
    notifySteamBlocked('Portal', { error: 'refused', kind })
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Portal' })
    )
  })

  it('stays quiet for other failures', () => {
    notifySteamBlocked('Portal', { error: 'disk full', kind: 'disk_full' })
    expect(notify).not.toHaveBeenCalled()
  })
})

describe('withoutPlatformFlag', () => {
  it('drops the flag and its value', () => {
    expect(
      withoutPlatformFlag(['--platform', 'windows', '--steam-mode', 'host'])
    ).toEqual(['--steam-mode', 'host'])
    expect(withoutPlatformFlag(['--platform', 'linux'])).toEqual([])
  })

  it('leaves other flags alone', () => {
    expect(withoutPlatformFlag(['--steam'])).toEqual(['--steam'])
  })
})

describe('pickLaunchTarget', () => {
  const targets = [
    { id: 'linux', available: true, missing: null },
    { id: 'windows-host', available: false, missing: 'build' },
    { id: 'windows-runtime', available: false, missing: 'steam-runtime' }
  ]

  it('returns an available pick', () => {
    expect(pickLaunchTarget(targets, 'linux', false)?.id).toBe('linux')
  })

  it('keeps a pick whose build is missing only when Aurelia installs it', () => {
    expect(pickLaunchTarget(targets, 'windows-host', false)).toBeUndefined()
    expect(pickLaunchTarget(targets, 'windows-host', true)?.id).toBe(
      'windows-host'
    )
  })

  it('never keeps a pick missing its Steam runtime', () => {
    expect(pickLaunchTarget(targets, 'windows-runtime', true)).toBeUndefined()
  })

  it('returns nothing without a pick', () => {
    expect(pickLaunchTarget(targets, undefined, true)).toBeUndefined()
  })
})

describe('isSteamSupported', () => {
  const load = async (
    env: { isMac: boolean; isFlatpak: boolean },
    {
      aureliaExists = false,
      steamExperimentalSupport = false
    }: { aureliaExists?: boolean; steamExperimentalSupport?: boolean } = {}
  ) => {
    let mod: typeof import('../utils') | undefined
    await jest.isolateModulesAsync(async () => {
      jest.doMock('backend/constants/environment', () => ({
        isWindows: false,
        ...env
      }))
      jest.doMock('graceful-fs', () => ({
        existsSync: () => aureliaExists
      }))
      const { GlobalConfig: IsolatedGlobalConfig } =
        await import('backend/config')
      IsolatedGlobalConfig.setConfigValue('experimentalFeatures', {
        steamExperimentalSupport
      })
      mod = await import('../utils')
    })
    return mod!
  }

  it('is supported on native Linux', async () => {
    const utils = await load({ isMac: false, isFlatpak: false })
    expect(utils.isSteamSupported()).toBe(true)
  })

  it('is disabled in the Flatpak until enabled in Advanced settings', async () => {
    const utils = await load({ isMac: false, isFlatpak: true })
    expect(utils.isSteamSupported()).toBe(false)

    const enabled = await load(
      { isMac: false, isFlatpak: true },
      { steamExperimentalSupport: true }
    )
    expect(enabled.isSteamSupported()).toBe(true)
  })

  it('is disabled on macOS until enabled in Advanced settings', async () => {
    const utils = await load(
      { isMac: true, isFlatpak: false },
      { aureliaExists: true }
    )
    expect(utils.isSteamSupported()).toBe(false)

    const enabled = await load(
      { isMac: true, isFlatpak: false },
      { aureliaExists: true, steamExperimentalSupport: true }
    )
    expect(enabled.isSteamSupported()).toBe(true)
  })

  it('is disabled on macOS without an Aurelia binary', async () => {
    const utils = await load(
      { isMac: true, isFlatpak: false },
      { steamExperimentalSupport: true }
    )
    expect(utils.isSteamSupported()).toBe(false)
  })
})
