import { GameInfo, GameSettings } from 'common/types'

import ZoomGame from '../games'
import { stopNativeGame } from '../stop'
import { sendGameStatusUpdate, shutdownWine } from 'backend/utils'

jest.mock('node:fs/promises', (): typeof import('node:fs/promises') => ({
  ...jest.requireActual<typeof import('node:fs/promises')>('node:fs/promises'),
  rm: jest.fn(),
  writeFile: jest.fn()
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
jest.mock('../stop', (): typeof import('../stop') => ({
  ...jest.requireActual<typeof import('../stop')>('../stop'),
  stopNativeGame: jest.fn()
}))

const stopNativeGameMock = jest.mocked(stopNativeGame)
const shutdownWineMock = jest.mocked(shutdownWine)
const sendGameStatusUpdateMock = jest.mocked(sendGameStatusUpdate)

function mockGame(platform: string) {
  const game = new ZoomGame('zoom-1')
  const gameInfo = {
    install: {
      platform,
      executable: 'start.sh',
      install_path: '/games/foo'
    }
  } as unknown as GameInfo

  jest.spyOn(game, 'getGameInfo').mockReturnValue(gameInfo)
  jest
    .spyOn(game, 'getSettings')
    .mockResolvedValue({} as unknown as GameSettings)

  return game
}

describe('ZoomGame.stop', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('kills the native process tree on Linux without shutting Wine down', async () => {
    stopNativeGameMock.mockReturnValue([100, 101])

    await mockGame('linux').stop()

    expect(stopNativeGameMock).toHaveBeenCalledWith('start.sh', '/games/foo')
    expect(shutdownWineMock).not.toHaveBeenCalled()
    expect(sendGameStatusUpdateMock).toHaveBeenCalledWith({
      appName: 'zoom-1',
      runner: 'zoom',
      status: 'done'
    })
  })

  it('shuts Wine down for a Wine game and does not kill native processes', async () => {
    await mockGame('windows').stop()

    expect(shutdownWineMock).toHaveBeenCalled()
    expect(stopNativeGameMock).not.toHaveBeenCalled()
    expect(sendGameStatusUpdateMock).toHaveBeenCalledWith({
      appName: 'zoom-1',
      runner: 'zoom',
      status: 'done'
    })
  })
})
