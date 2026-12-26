import { GameInfo, GameSettings } from 'common/types'
import { Game } from 'common/types/game_manager'
import { getKnownFixesFor } from 'backend/known_fixes/utils'
// Import the module under test (which pulls the real store manager index)
// before importing the launcher, so the launcher mock is created once for
// every module in the graph instead of being re-created while
// jest.requireActual loads the index transitively.
import { launchGame } from '../games'
import { GameConfig } from '../../../game_config'
import { callRunner, prepareLaunch, setupWrappers } from '../../../launcher'

jest.mock('../../../launcher', (): typeof import('../../../launcher') => ({
  ...jest.requireActual<typeof import('../../../launcher')>(
    '../../../launcher'
  ),
  prepareLaunch: jest.fn(),
  prepareWineLaunch: jest.fn(),
  setupWrapperEnvVars: jest.fn(() => ({})),
  setupWrappers: jest.fn(() => []),
  callRunner: jest.fn(),
  launchCleanup: jest.fn()
}))
jest.mock('../../../game_config', () => ({
  GameConfig: { get: jest.fn() }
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
  LogPrefix: { Backend: 'Backend' }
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
jest.mock('i18next', () => ({
  t: (key: string) => key,
  default: { t: (key: string) => key }
}))

const prepareLaunchMock = jest.mocked(prepareLaunch)
const setupWrappersMock = jest.mocked(setupWrappers)
const callRunnerMock = jest.mocked(callRunner)
const gameConfigGetMock = jest.mocked(GameConfig.get)
const getKnownFixesForMock = jest.mocked(getKnownFixesFor)

const logWriter = {
  logError: jest.fn(),
  logWarning: jest.fn(),
  logInfo: jest.fn(),
  logDebug: jest.fn(),
  writeString: jest.fn()
}

function mockSettings(envVariables: { key: string; value: string }[]) {
  const settings = {
    launcherArgs: '',
    enviromentOptions: envVariables
  } as unknown as GameSettings

  gameConfigGetMock.mockReturnValue({
    config: null,
    getSettings: jest.fn().mockResolvedValue(settings)
  } as unknown as GameConfig)
}

function mockGame(runner: string) {
  const gameInfo = {
    app_name: `${runner}-game`,
    runner,
    title: `Some ${runner} game`,
    install: {
      platform: 'Windows',
      install_path: '.',
      executable: process.execPath
    },
    is_installed: true
  } as unknown as GameInfo

  return {
    getGameInfo: () => gameInfo,
    isNative: () => true
  } as unknown as Game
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
  callRunnerMock.mockResolvedValue({ stdout: '', stderr: '' })
})

describe('launchGame env precedence', () => {
  beforeEach(() => {
    getKnownFixesForMock.mockReturnValue({
      title: 'Some itchio game',
      envVariables: {
        KNOWN_FIX_OVERRIDDEN: 'from-known-fixes',
        KNOWN_FIX_DEFAULT: true
      } as unknown as Record<string, string>
    })
  })

  it('lets user-configured env variables win over a known fix for the same variable', async () => {
    mockSettings([{ key: 'KNOWN_FIX_OVERRIDDEN', value: 'from-user-env' }])

    const result = await launchGame(mockGame('itchio'), logWriter as never)

    expect(result).toBe(true)
    const env = callRunnerMock.mock.calls[0][2]?.env
    expect(env?.KNOWN_FIX_OVERRIDDEN).toBe('from-user-env')
  })

  it('keeps known-fix variables as defaults for variables the user did not set', async () => {
    mockSettings([{ key: 'KNOWN_FIX_OVERRIDDEN', value: 'from-user-env' }])

    const result = await launchGame(mockGame('itchio'), logWriter as never)

    expect(result).toBe(true)
    const env = callRunnerMock.mock.calls[0][2]?.env
    expect(env?.KNOWN_FIX_DEFAULT).toBe('true')
  })

  it('applies only user env for sideloaded games, which have no known fixes', async () => {
    getKnownFixesForMock.mockReturnValue(null)
    mockSettings([{ key: 'USER_ONLY_VAR', value: 'user-value' }])

    const result = await launchGame(mockGame('sideload'), logWriter as never)

    expect(result).toBe(true)
    const env = callRunnerMock.mock.calls[0][2]?.env
    expect(env?.USER_ONLY_VAR).toBe('user-value')
    expect(env?.KNOWN_FIX_OVERRIDDEN).toBeUndefined()
    expect(env?.KNOWN_FIX_DEFAULT).toBeUndefined()
  })
})
