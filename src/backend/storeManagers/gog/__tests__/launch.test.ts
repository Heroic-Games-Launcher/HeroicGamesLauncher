import { GameInfo, GameSettings } from 'common/types'
import { libraryManagerMap } from 'backend/storeManagers'
import { prepareLaunch, setupWrappers } from '../../../launcher'
import { getKnownFixesFor } from 'backend/known_fixes/utils'
import GOGGame from '../games'

jest.mock('../../../launcher', (): typeof import('../../../launcher') => ({
  ...jest.requireActual<typeof import('../../../launcher')>(
    '../../../launcher'
  ),
  prepareLaunch: jest.fn(),
  prepareWineLaunch: jest.fn(),
  setupWrapperEnvVars: jest.fn(() => ({})),
  setupWrappers: jest.fn(() => []),
  launchCleanup: jest.fn()
}))
jest.mock('backend/known_fixes/utils', () => ({
  getKnownFixesFor: jest.fn()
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
  getRunnerLogWriter: jest.fn(() => ({ writeString: jest.fn() })),
  LogPrefix: { Gog: 'Gog', Backend: 'Backend' }
}))
jest.mock('backend/constants/environment', () => ({
  isLinux: true,
  isMac: false,
  isWindows: false
}))
jest.mock('backend/utils', (): typeof import('backend/utils') => ({
  ...jest.requireActual<typeof import('backend/utils')>('backend/utils'),
  shutdownWine: jest.fn(),
  sendGameStatusUpdate: jest.fn()
}))
jest.mock('i18next', () => ({ t: (key: string) => key }))

const prepareLaunchMock = jest.mocked(prepareLaunch)
const setupWrappersMock = jest.mocked(setupWrappers)
const getKnownFixesForMock = jest.mocked(getKnownFixesFor)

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
  const game = new GOGGame('1207664643')
  const gameInfo = {
    app_name: '1207664643',
    runner: 'gog',
    title: 'Some GOG Game',
    install: {
      platform: 'Windows',
      install_path: '.'
    },
    is_installed: true
  } as unknown as GameInfo

  jest.spyOn(game, 'getGameInfo').mockReturnValue(gameInfo)
  jest.spyOn(game, 'getSettings').mockResolvedValue({
    launcherArgs: '',
    enviromentOptions: envVariables
  } as unknown as GameSettings)
  jest.spyOn(game, 'isNative').mockReturnValue(true)

  return game
}

beforeEach(() => {
  prepareLaunchMock.mockResolvedValue({
    success: true,
    rpcClient: undefined,
    mangoHudCommand: [],
    gameModeBin: undefined,
    gameScopeCommand: [],
    steamRuntime: []
  })
  setupWrappersMock.mockReturnValue([])
  runRunnerCommandMock = jest
    .spyOn(libraryManagerMap['gog'], 'runRunnerCommand')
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

describe('GOGGame.launch env precedence', () => {
  beforeEach(() => {
    getKnownFixesForMock.mockReturnValue({
      title: 'Some GOG Game',
      envVariables: {
        KNOWN_FIX_OVERRIDDEN: 'from-known-fixes',
        KNOWN_FIX_DEFAULT: true
      } as unknown as Record<string, string>
    })
  })

  it('lets user-configured env variables win over a known fix for the same variable', async () => {
    const result = await mockGame({
      envVariables: [{ key: 'KNOWN_FIX_OVERRIDDEN', value: 'from-user-env' }]
    }).launch(logWriter as never)

    expect(result).toBe(true)
    const env = runRunnerCommandMock.mock.calls[0][1]?.env
    expect(env?.KNOWN_FIX_OVERRIDDEN).toBe('from-user-env')
  })

  it('keeps known-fix variables as defaults for variables the user did not set', async () => {
    const result = await mockGame({
      envVariables: [{ key: 'KNOWN_FIX_OVERRIDDEN', value: 'from-user-env' }]
    }).launch(logWriter as never)

    expect(result).toBe(true)
    const env = runRunnerCommandMock.mock.calls[0][1]?.env
    expect(env?.KNOWN_FIX_DEFAULT).toBe('true')
  })
})
