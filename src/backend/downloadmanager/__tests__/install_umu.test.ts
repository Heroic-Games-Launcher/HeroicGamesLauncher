import { installQueueElement } from '../utils'
import { download } from 'backend/wine/runtimes/runtimes'
import { getUmuPath, isUmuSupported } from 'backend/utils/compatibility_layers'
import { libraryManagerMap } from 'backend/storeManagers'
import { isOnline } from 'backend/online_monitor'
import type { GameSettings, InstallParams } from 'common/types'

jest.mock('backend/storeManagers', () => {
  const game = {
    getGameInfo: () => ({ title: 'Proton Game' }),
    getSettings: jest.fn(),
    isNative: jest.fn(),
    install: jest.fn()
  }
  const manager = {
    getGameInfo: () => ({ title: 'Proton Game' }),
    getGame: () => game
  }
  return { libraryManagerMap: { gog: manager } }
})
jest.mock('../../utils', () => ({
  isEpicServiceOffline: jest.fn(async () => false),
  sendGameStatusUpdate: jest.fn()
}))
jest.mock('backend/dialog/dialog', () => ({
  notify: jest.fn(),
  showDialogBoxModalAuto: jest.fn()
}))
jest.mock('backend/logger', () => ({
  logError: jest.fn(),
  logInfo: jest.fn(),
  logWarning: jest.fn(),
  logDebug: jest.fn(),
  LogPrefix: {
    DownloadManager: 'DownloadManager',
    Runtime: 'Runtime',
    Backend: 'Backend'
  }
}))
jest.mock('backend/online_monitor', () => ({
  isOnline: jest.fn(),
  onConnectivityChange: jest.fn()
}))
jest.mock('backend/storeManagers/gog/constants', () => ({
  gogdlConfigPath: '/nonexistent'
}))
jest.mock('backend/constants/environment', () => ({
  ...jest.requireActual<typeof import('backend/constants/environment')>(
    'backend/constants/environment'
  ),
  isLinux: true,
  isMac: false,
  isWindows: false
}))
jest.mock('backend/utils/compatibility_layers', () => ({
  getUmuPath: jest.fn(),
  isUmuSupported: jest.fn()
}))
jest.mock('backend/wine/runtimes/runtimes', () => ({
  download: jest.fn(),
  isInstalled: jest.fn()
}))

const downloadMock = jest.mocked(download)
const isUmuSupportedMock = jest.mocked(isUmuSupported)
const getUmuPathMock = jest.mocked(getUmuPath)
const isOnlineMock = jest.mocked(isOnline)

const game = libraryManagerMap['gog'].getGame('proton-game')
const getSettingsMock = jest.mocked(game.getSettings)
const isNativeMock = jest.mocked(game.isNative)
const installMock = jest.mocked(game.install)

const protonSettings = {
  wineVersion: { type: 'proton', bin: '/proton/proton', name: 'GE-Proton' },
  disableUMU: false,
  steamRuntime: false
} as unknown as GameSettings

const params: InstallParams = {
  appName: 'proton-game',
  runner: 'gog',
  path: '/games',
  platformToInstall: 'windows',
  gameInfo: { title: 'Proton Game' } as never
}

beforeEach(() => {
  isOnlineMock.mockReturnValue(true)
  getSettingsMock.mockResolvedValue(protonSettings)
  isNativeMock.mockReturnValue(false)
  installMock.mockResolvedValue({ status: 'done' })
  getUmuPathMock.mockResolvedValue('/nonexistent/umu/umu_run.py')
  isUmuSupportedMock.mockResolvedValue(true)
  downloadMock.mockResolvedValue(true)
})

describe('installQueueElement UMU runtime download', () => {
  it('downloads UMU after installing a Proton game on Linux', async () => {
    const result = await installQueueElement(params)

    expect(result).toEqual({ status: 'done' })
    expect(isUmuSupportedMock).toHaveBeenCalledWith(protonSettings, false)
    expect(downloadMock).toHaveBeenCalledWith('umu')
  })

  it('downloads UMU after installing a native game that uses a Steam runtime', async () => {
    isNativeMock.mockReturnValue(true)
    getSettingsMock.mockResolvedValue({
      ...protonSettings,
      steamRuntime: 'umu-scout'
    } as unknown as GameSettings)

    await installQueueElement(params)

    expect(downloadMock).toHaveBeenCalledWith('umu')
  })

  it('does not download UMU for a game that does not use it', async () => {
    isUmuSupportedMock.mockResolvedValue(false)

    await installQueueElement(params)

    expect(downloadMock).not.toHaveBeenCalled()
  })

  it('keeps the install successful when downloading UMU fails', async () => {
    downloadMock.mockResolvedValue(false)

    await expect(installQueueElement(params)).resolves.toEqual({
      status: 'done'
    })
  })

  it('skips the UMU download and resolves the install when offline after install', async () => {
    // Online when the install starts, offline by the time it finishes.
    installMock.mockImplementation(() => {
      isOnlineMock.mockReturnValue(false)
      return Promise.resolve({ status: 'done' })
    })

    await expect(installQueueElement(params)).resolves.toEqual({
      status: 'done'
    })
    expect(downloadMock).not.toHaveBeenCalled()
  })
})
