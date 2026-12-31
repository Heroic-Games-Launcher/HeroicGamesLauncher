import { GameInfo, GameSettings } from 'common/types'
import { getKnownFixesFor } from 'backend/known_fixes/utils'
// Import the module under test (which pulls the real store manager index)
// before importing the launcher, so the launcher mock is created once for
// every module in the graph instead of being re-created while
// jest.requireActual loads the index transitively.
import ZoomGame from '../games'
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
  LogPrefix: { Zoom: 'Zoom', Backend: 'Backend' }
}))
jest.mock('backend/constants/environment', () => ({
  isLinux: true,
  isMac: false,
  isWindows: false
}))
jest.mock('../../../utils', (): typeof import('backend/utils') => ({
  ...jest.requireActual<typeof import('backend/utils')>('backend/utils'),
  shutdownWine: jest.fn(),
  sendGameStatusUpdate: jest.fn()
}))
jest.mock('i18next', () => ({ t: (key: string) => key }))

const prepareLaunchMock = jest.mocked(prepareLaunch)
const setupWrappersMock = jest.mocked(setupWrappers)
const callRunnerMock = jest.mocked(callRunner)
const getKnownFixesForMock = jest.mocked(getKnownFixesFor)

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
  const game = new ZoomGame('zoom-1')
  const gameInfo = {
    app_name: 'zoom-1',
    runner: 'zoom',
    title: 'Some Zoom Game',
    install: {
      platform: 'Windows',
      install_path: '.',
      executable: 'game.exe'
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
  callRunnerMock.mockResolvedValue({ stdout: '', stderr: '' })
})

describe('ZoomGame.launch env precedence', () => {
  beforeEach(() => {
    getKnownFixesForMock.mockReturnValue({
      title: 'Some Zoom Game',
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
    const env = callRunnerMock.mock.calls[0][2]?.env
    expect(env?.KNOWN_FIX_OVERRIDDEN).toBe('from-user-env')
  })

  it('keeps known-fix variables as defaults for variables the user did not set', async () => {
    const result = await mockGame({
      envVariables: [{ key: 'KNOWN_FIX_OVERRIDDEN', value: 'from-user-env' }]
    }).launch(logWriter as never)

    expect(result).toBe(true)
    const env = callRunnerMock.mock.calls[0][2]?.env
    expect(env?.KNOWN_FIX_DEFAULT).toBe('true')
  })
})
