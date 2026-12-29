import { mkdirSync, rmSync, writeFileSync } from 'graceful-fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { prepareLaunch } from '../launcher'
import { download, isInstalled } from '../wine/runtimes/runtimes'
import * as compatibilityLayers from '../utils/compatibility_layers'
import { isOnline } from '../online_monitor'
import { logWarning } from '../logger'
import type { GameInfo, GameSettings } from 'common/types'
import type LogWriter from '../logger/log_writer'

jest.mock('../wine/runtimes/runtimes', () => ({
  download: jest.fn(),
  isInstalled: jest.fn()
}))
jest.mock('../storeManagers', () => ({
  libraryManagerMap: {
    gog: {
      getGame: () => ({ isNative: () => false })
    }
  }
}))
jest.mock('../config', () => ({
  GlobalConfig: {
    get: () => ({
      getSettings: () => ({ discordRPC: false })
    })
  }
}))
jest.mock('../logger', () => ({
  logDebug: jest.fn(),
  logError: jest.fn(),
  logInfo: jest.fn(),
  logWarning: jest.fn(),
  LogPrefix: {
    Backend: 'Backend',
    Runtime: 'Runtime',
    GOG: 'GOG'
  }
}))
jest.mock('../online_monitor', () => ({
  isOnline: jest.fn(),
  onConnectivityChange: jest.fn()
}))
jest.mock('../constants/environment', () => ({
  ...jest.requireActual<typeof import('../constants/environment')>(
    '../constants/environment'
  ),
  isLinux: true,
  isMac: false,
  isWindows: false,
  isSteamDeck: false,
  isSteamDeckGameMode: false,
  isFlatpak: false,
  flatpakRuntimeVersion: ''
}))
jest.mock('../utils/systeminfo', () => ({
  getSystemInfo: async () => ({}),
  formatSystemInfo: async () => ''
}))
jest.mock('../anticheat/utils', () => ({
  gameAnticheatInfo: async () => null
}))
jest.mock('../known_fixes/utils', () => ({
  getKnownFixesFor: () => null
}))
jest.mock('../tools', () => ({
  DXVK: {},
  Winetricks: {},
  runWineCommandOnGame: jest.fn()
}))
jest.mock('../dialog/dialog', () => ({
  showDialogBoxModalAuto: jest.fn()
}))
jest.mock('../ipc', () => ({
  sendFrontendMessage: jest.fn()
}))
jest.mock('../main_window', () => ({
  getMainWindow: jest.fn()
}))
jest.mock('../storeManagers/legendary/eos_overlay/eos_overlay', () => ({
  isEnabled: jest.fn(() => false)
}))
jest.mock('../storeManagers/steam/aurelia', () => ({
  stopAureliaDaemonOnExit: jest.fn()
}))

const downloadMock = jest.mocked(download)
const isInstalledMock = jest.mocked(isInstalled)
const isOnlineMock = jest.mocked(isOnline)
const logWarningMock = jest.mocked(logWarning)

const logWriter = {
  logInfo: jest.fn(),
  logWarning: jest.fn(),
  logError: jest.fn(),
  logDebug: jest.fn()
} as unknown as LogWriter

const gameInfo = {
  app_name: 'proton-game',
  runner: 'gog',
  title: 'Proton Game',
  canRunOffline: true,
  install: {
    platform: 'windows',
    install_path: '/games/proton'
  }
} as unknown as GameInfo

const protonSettings = {
  wineVersion: { type: 'proton', bin: '/proton/proton', name: 'GE-Proton' },
  disableUMU: false,
  offlineMode: false,
  showMangohud: false,
  useGameMode: false,
  steamRuntime: false
} as unknown as GameSettings

const missingUmuPath = join(tmpdir(), 'heroic-test-missing-umu', 'umu_run.py')
const existingUmuDir = join(tmpdir(), 'heroic-test-existing-umu')
const existingUmuPath = join(existingUmuDir, 'umu_run.py')

let getUmuPathSpy: jest.SpyInstance
let isUmuSupportedSpy: jest.SpyInstance

beforeEach(() => {
  rmSync(missingUmuPath, { force: true })
  rmSync(existingUmuDir, { recursive: true, force: true })

  getUmuPathSpy = jest
    .spyOn(compatibilityLayers, 'getUmuPath')
    .mockResolvedValue(missingUmuPath)
  isUmuSupportedSpy = jest
    .spyOn(compatibilityLayers, 'isUmuSupported')
    .mockResolvedValue(true)

  isOnlineMock.mockReturnValue(true)
  isInstalledMock.mockResolvedValue(false)
  downloadMock.mockResolvedValue(false)
})

afterEach(() => {
  jest.restoreAllMocks()
  rmSync(existingUmuDir, { recursive: true, force: true })
})

describe('prepareLaunch UMU handling', () => {
  it('falls back to direct Proton when downloading UMU fails', async () => {
    const result = await prepareLaunch(
      protonSettings,
      logWriter,
      gameInfo,
      false
    )

    expect(downloadMock).toHaveBeenCalledWith('umu')
    expect(isUmuSupportedSpy).toHaveBeenCalledWith(protonSettings, false)
    expect(result.success).toBe(true)
    expect(result.steamRuntime).toBeUndefined()
    expect(logWarningMock).toHaveBeenCalledWith(
      expect.stringContaining('without UMU'),
      'Backend'
    )
  })

  it('uses an already installed UMU runtime offline without downloading', async () => {
    mkdirSync(existingUmuDir, { recursive: true })
    writeFileSync(existingUmuPath, '')

    getUmuPathSpy.mockResolvedValue(existingUmuPath)
    isOnlineMock.mockReturnValue(false)

    const result = await prepareLaunch(
      protonSettings,
      logWriter,
      gameInfo,
      false
    )

    expect(downloadMock).not.toHaveBeenCalled()
    expect(result.success).toBe(true)
    expect(result.steamRuntime).toEqual([existingUmuPath])
  })
})
