import { join as mockJoin } from 'path'
import { GameInfo, GameSettings } from 'common/types'
import { libraryManagerMap } from 'backend/storeManagers'
import {
  getKnownFixesEnvVariables,
  getWinePath,
  prepareLaunch,
  prepareWineLaunch,
  setupWrappers
} from '../../../launcher'
import { getKnownFixesFor } from 'backend/known_fixes/utils'
import {
  getWineFlags,
  isUmuSupported
} from 'backend/utils/compatibility_layers'
import { logWarning } from 'backend/logger'
import LegendaryGame from '../games'

jest.mock('../../../launcher', (): typeof import('../../../launcher') => ({
  ...jest.requireActual<typeof import('../../../launcher')>(
    '../../../launcher'
  ),
  prepareLaunch: jest.fn(),
  prepareWineLaunch: jest.fn(),
  setupWrapperEnvVars: jest.fn(() => ({})),
  setupWrappers: jest.fn(() => []),
  getWinePath: jest.fn(),
  launchCleanup: jest.fn()
}))
jest.mock('backend/known_fixes/utils', () => ({
  getKnownFixesFor: jest.fn()
}))
jest.mock('backend/utils/compatibility_layers', () => ({
  getWineFlags: jest.fn(),
  isUmuSupported: jest.fn()
}))
jest.mock('backend/constants/paths', () => ({
  ...jest.requireActual<typeof import('backend/constants/paths')>(
    'backend/constants/paths'
  ),
  fakeEpicExePath: mockJoin(process.cwd(), 'package.json')
}))
jest.mock('../../../dialog/dialog', () => ({
  showDialogBoxModalAuto: jest.fn()
}))
jest.mock('backend/logger', () => ({
  logError: jest.fn(),
  logInfo: jest.fn(),
  logWarning: jest.fn(),
  logDebug: jest.fn(),
  createGameLogWriter: jest.fn(),
  LogPrefix: { Legendary: 'Legendary', Backend: 'Backend' }
}))
jest.mock('backend/constants/environment', () => ({
  isLinux: true,
  isMac: false,
  isWindows: false
}))
jest.mock('backend/utils', (): typeof import('backend/utils') => ({
  ...jest.requireActual<typeof import('backend/utils')>('backend/utils'),
  shutdownWine: jest.fn(),
  sendGameStatusUpdate: jest.fn(),
  sendProgressUpdate: jest.fn()
}))
jest.mock('i18next', () => ({ t: (key: string) => key }))

const prepareLaunchMock = jest.mocked(prepareLaunch)
const prepareWineLaunchMock = jest.mocked(prepareWineLaunch)
const getWinePathMock = jest.mocked(getWinePath)
const setupWrappersMock = jest.mocked(setupWrappers)
const getKnownFixesForMock = jest.mocked(getKnownFixesFor)
const getWineFlagsMock = jest.mocked(getWineFlags)
const isUmuSupportedMock = jest.mocked(isUmuSupported)
const logWarningMock = jest.mocked(logWarning)

let runRunnerCommandMock: jest.SpyInstance

const logWriter = {
  logError: jest.fn(),
  logWarning: jest.fn(),
  logInfo: jest.fn(),
  logDebug: jest.fn(),
  writeString: jest.fn()
}

function mockGame({
  envVariables = []
}: {
  envVariables?: { key: string; value: string }[]
} = {}) {
  const game = new LegendaryGame('GTA5Enhanced' as never)
  const gameInfo = {
    app_name: 'GTA5Enhanced',
    runner: 'legendary',
    title: 'GTA V Enhanced',
    install: {
      platform: 'Windows',
      install_path: '.'
    },
    is_installed: true,
    canRunOffline: false
  } as unknown as GameInfo

  jest.spyOn(game, 'getGameInfo').mockReturnValue(gameInfo)
  jest.spyOn(game, 'getSettings').mockResolvedValue({
    launcherArgs: '',
    language: '',
    enviromentOptions: envVariables,
    wineVersion: { type: 'wine' }
  } as unknown as GameSettings)
  jest.spyOn(game, 'isNative').mockReturnValue(false)

  return game
}

beforeEach(() => {
  prepareLaunchMock.mockResolvedValue({
    success: true,
    rpcClient: undefined,
    mangoHudCommand: [],
    gameModeBin: undefined,
    gameScopeCommand: [],
    steamRuntime: [],
    offlineMode: false
  })
  prepareWineLaunchMock.mockResolvedValue({ success: true, envVars: {} })
  setupWrappersMock.mockReturnValue([])
  getWinePathMock.mockResolvedValue('')
  getWineFlagsMock.mockResolvedValue({})
  isUmuSupportedMock.mockResolvedValue(false)
  runRunnerCommandMock = jest
    .spyOn(libraryManagerMap['legendary'], 'runRunnerCommand')
    .mockResolvedValue({
      error: undefined,
      abort: false,
      stdout: '',
      stderr: ''
    })
})

afterEach(() => {
  runRunnerCommandMock.mockRestore()
})

describe('getKnownFixesEnvVariables', () => {
  it('normalizes non-string values from the known-fixes JSON', () => {
    getKnownFixesForMock.mockReturnValue({
      title: 'Some Game',
      envVariables: {
        USE_FAKE_EPIC_EXE: true,
        SOME_NUMBER: 60
      } as unknown as Record<string, string>
    })

    expect(getKnownFixesEnvVariables('SomeGame', 'legendary')).toEqual({
      USE_FAKE_EPIC_EXE: 'true',
      SOME_NUMBER: '60'
    })
  })
})

describe('LegendaryGame.launch USE_FAKE_EPIC_EXE', () => {
  it.each(['false', '0'])(
    'lets user USE_FAKE_EPIC_EXE=%s win over a known-fix enabling it',
    async (userValue) => {
      getKnownFixesForMock.mockReturnValue({
        title: 'GTA V Enhanced',
        envVariables: {
          USE_FAKE_EPIC_EXE: true
        } as unknown as Record<string, string>
      })

      const result = await mockGame({
        envVariables: [{ key: 'USE_FAKE_EPIC_EXE', value: userValue }]
      }).launch(logWriter as never)

      expect(result).toBe(true)
      const env = runRunnerCommandMock.mock.calls[0][1]?.env
      expect(env?.USE_FAKE_EPIC_EXE).toBe(userValue)
      expect(env?.LEGENDARY_WRAPPER_EXE).toBeUndefined()
      expect(getWinePathMock).not.toHaveBeenCalled()
    }
  )

  it('continues without the wrapper when getWinePath returns an empty path', async () => {
    getKnownFixesForMock.mockReturnValue({
      title: 'GTA V Enhanced',
      envVariables: {
        USE_FAKE_EPIC_EXE: true
      } as unknown as Record<string, string>
    })
    getWinePathMock.mockResolvedValue('')

    const result = await mockGame({
      envVariables: [{ key: 'USE_FAKE_EPIC_EXE', value: '1' }]
    }).launch(logWriter as never)

    expect(result).toBe(true)
    expect(getWinePathMock).toHaveBeenCalled()
    expect(logWarningMock).toHaveBeenCalledWith(
      expect.stringContaining('Continuing without the wrapper'),
      'Legendary'
    )
    expect(logWriter.logWarning).toHaveBeenCalledWith(
      expect.stringContaining('Continuing without the wrapper')
    )
    const env = runRunnerCommandMock.mock.calls[0][1]?.env
    expect(env?.USE_FAKE_EPIC_EXE).toBe('1')
    expect(env?.LEGENDARY_WRAPPER_EXE).toBeUndefined()
  })

  it('continues without the wrapper when copying the fake exe fails', async () => {
    getKnownFixesForMock.mockReturnValue({
      title: 'GTA V Enhanced',
      envVariables: {
        USE_FAKE_EPIC_EXE: true
      } as unknown as Record<string, string>
    })
    getWinePathMock.mockResolvedValue(
      '/nonexistent-prefix/drive_c/windows/command/EpicGamesLauncher.exe'
    )

    const result = await mockGame({
      envVariables: [{ key: 'USE_FAKE_EPIC_EXE', value: '1' }]
    }).launch(logWriter as never)

    expect(result).toBe(true)
    expect(logWarningMock).toHaveBeenCalledWith(
      expect.stringContaining('Failed to copy'),
      'Legendary'
    )
    const env = runRunnerCommandMock.mock.calls[0][1]?.env
    expect(env?.LEGENDARY_WRAPPER_EXE).toBeUndefined()
  })
})
