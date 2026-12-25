import { SteamUser } from '../user'
import { hasAureliaSession, runAurelia } from '../aurelia'

const mockForget = jest.fn<void, [string]>()

jest.mock('../aurelia', () => ({
  AureliaError: class extends Error {},
  hasAureliaSession: jest.fn(),
  runAurelia: jest.fn(),
  runAureliaCommand: jest.fn(),
  parseAureliaJson: jest.fn(),
  makeAureliaQrHandler: jest.fn(),
  makeAureliaLoginHandler: jest.fn()
}))
jest.mock('../electronStores', () => ({
  configStore: {
    get: jest.fn(),
    set: jest.fn(),
    delete: (key: string) => {
      mockForget(key)
    }
  }
}))
jest.mock('backend/logger', () => ({
  logError: jest.fn(),
  logInfo: jest.fn(),
  logWarning: jest.fn(),
  LogPrefix: { Steam: 'Steam' }
}))
jest.mock('backend/utils', () => ({ clearCache: jest.fn() }))
jest.mock('backend/ipc', () => ({ sendFrontendMessage: jest.fn() }))
jest.mock('backend/utils/aborthandler/aborthandler', () => ({
  callAbortController: jest.fn()
}))
jest.mock('backend/recent_games/recent_games', () => ({
  notifyRecentGamesChanged: jest.fn()
}))

const session = hasAureliaSession as jest.MockedFunction<
  typeof hasAureliaSession
>
const run = runAurelia as jest.MockedFunction<typeof runAurelia>

describe('Steam account checks', () => {
  it('never starts Aurelia without a session', async () => {
    session.mockReturnValue(false)

    await expect(SteamUser.getAccounts()).resolves.toEqual([])
    await expect(SteamUser.getUserDetails()).resolves.toBeUndefined()
    await expect(SteamUser.isLoggedIn()).resolves.toBe(false)

    expect(run).not.toHaveBeenCalled()
    expect(mockForget).toHaveBeenCalledWith('isLoggedIn')
  })

  it('asks Aurelia when a session exists', async () => {
    session.mockReturnValue(true)
    run.mockResolvedValueOnce({ steam_id: 7, account_name: 'gabe' })

    await expect(SteamUser.getAccounts()).resolves.toEqual([
      { steamId: '7', username: 'gabe' }
    ])
    expect(run).toHaveBeenCalledWith(['account'])
  })
})
