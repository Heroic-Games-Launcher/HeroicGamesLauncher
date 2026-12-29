import { GameInfo, GameSettings } from 'common/types'

import ZoomGame from '../games'
import {
  callRunner,
  prepareLaunch,
  prepareWineLaunch,
  runWineCommand
} from '../../../launcher'

jest.mock('../../../launcher', (): typeof import('../../../launcher') => ({
  ...jest.requireActual<typeof import('../../../launcher')>(
    '../../../launcher'
  ),
  prepareLaunch: jest.fn(),
  setupEnvVars: jest.fn(),
  setupWrapperEnvVars: jest.fn(),
  setupWrappers: jest.fn(),
  getKnownFixesEnvVariables: jest.fn(),
  callRunner: jest.fn(),
  prepareWineLaunch: jest.fn(),
  runWineCommand: jest.fn()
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
jest.mock('backend/utils', (): typeof import('backend/utils') => ({
  ...jest.requireActual<typeof import('backend/utils')>('backend/utils'),
  shutdownWine: jest.fn(),
  sendGameStatusUpdate: jest.fn()
}))

const prepareLaunchMock = jest.mocked(prepareLaunch)
const callRunnerMock = jest.mocked(callRunner)
const prepareWineLaunchMock = jest.mocked(prepareWineLaunch)
const runWineCommandMock = jest.mocked(runWineCommand)

function mockGame({
  platform,
  executable,
  isNative
}: {
  platform: string
  executable: string
  isNative: boolean
}) {
  const game = new ZoomGame('zoom-1')
  const gameInfo = {
    app_name: 'zoom-1',
    runner: 'zoom',
    title: 'Foo',
    install: {
      platform,
      executable,
      install_path: '.'
    }
  } as unknown as GameInfo

  jest.spyOn(game, 'getGameInfo').mockReturnValue(gameInfo)
  jest.spyOn(game, 'getSettings').mockResolvedValue({
    launcherArgs: '',
    wineVersion: { type: 'wine' }
  } as unknown as GameSettings)
  jest.spyOn(game, 'isNative').mockReturnValue(isNative)

  return game
}

const logWriter = {
  logError: jest.fn(),
  logWarning: jest.fn(),
  logInfo: jest.fn()
}

function mockRpcClient() {
  return { destroy: jest.fn() }
}

describe('ZoomGame.launch Discord RPC cleanup', () => {
  beforeEach(() => {
    prepareLaunchMock.mockResolvedValue({ success: true })
    callRunnerMock.mockResolvedValue({
      error: undefined,
      abort: false,
      stdout: '',
      stderr: ''
    })
    prepareWineLaunchMock.mockResolvedValue({ success: true, envVars: {} })
    runWineCommandMock.mockResolvedValue({
      code: 0,
      stdout: '',
      stderr: ''
    })
  })

  it('destroys the RPC client after a native game exits', async () => {
    const rpcClient = mockRpcClient()
    prepareLaunchMock.mockResolvedValue({ success: true, rpcClient })

    const result = await mockGame({
      platform: 'linux',
      executable: 'start.sh',
      isNative: true
    }).launch(logWriter as never)

    expect(result).toBe(true)
    expect(rpcClient.destroy).toHaveBeenCalledTimes(1)
  })

  it('destroys the RPC client when a native launch is aborted (stop)', async () => {
    const rpcClient = mockRpcClient()
    prepareLaunchMock.mockResolvedValue({ success: true, rpcClient })
    callRunnerMock.mockResolvedValue({
      error: undefined,
      abort: true,
      stdout: '',
      stderr: ''
    })

    const result = await mockGame({
      platform: 'linux',
      executable: 'start.sh',
      isNative: true
    }).launch(logWriter as never)

    expect(result).toBe(true)
    expect(rpcClient.destroy).toHaveBeenCalledTimes(1)
  })

  it('destroys the RPC client after a Wine game exits', async () => {
    const rpcClient = mockRpcClient()
    prepareLaunchMock.mockResolvedValue({ success: true, rpcClient })

    const result = await mockGame({
      platform: 'windows',
      executable: 'game.exe',
      isNative: false
    }).launch(logWriter as never)

    expect(result).toBe(true)
    expect(runWineCommandMock).toHaveBeenCalled()
    expect(rpcClient.destroy).toHaveBeenCalledTimes(1)
  })

  it('destroys the RPC client when launch preparation fails', async () => {
    const rpcClient = mockRpcClient()
    prepareLaunchMock.mockResolvedValue({
      success: false,
      failureReason: 'nope',
      rpcClient
    })

    const result = await mockGame({
      platform: 'linux',
      executable: 'start.sh',
      isNative: true
    }).launch(logWriter as never)

    expect(result).toBe(false)
    expect(rpcClient.destroy).toHaveBeenCalledTimes(1)
  })

  it('destroys the RPC client when Wine preparation fails', async () => {
    const rpcClient = mockRpcClient()
    prepareLaunchMock.mockResolvedValue({ success: true, rpcClient })
    prepareWineLaunchMock.mockResolvedValue({
      success: false,
      failureReason: 'wine nope',
      envVars: {}
    })

    const result = await mockGame({
      platform: 'windows',
      executable: 'game.exe',
      isNative: false
    }).launch(logWriter as never)

    expect(result).toBe(false)
    expect(rpcClient.destroy).toHaveBeenCalledTimes(1)
  })
})
