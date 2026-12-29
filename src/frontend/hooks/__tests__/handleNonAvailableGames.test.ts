/**
 * @jest-environment jsdom
 */
import { handleNonAvailableGames } from '../constants'

const setProbe = (implementation: () => Promise<boolean>) => {
  ;(window as unknown as { api: { isGameAvailable: jest.Mock } }).api = {
    isGameAvailable: jest.fn(implementation)
  }
}

describe('handleNonAvailableGames', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('treats a failed probe as available instead of throwing', async () => {
    setProbe(() => Promise.reject(new Error('reply was never sent')))

    await expect(handleNonAvailableGames('failed-probe', 'zoom')).resolves.toBe(
      true
    )
    expect(window.localStorage.getItem('nonAvailableGames')).toBeNull()
  })

  it('stores games reported as unavailable', async () => {
    setProbe(() => Promise.resolve(false))

    await expect(
      handleNonAvailableGames('missing-game', 'legendary')
    ).resolves.toBe(false)
    expect(window.localStorage.getItem('nonAvailableGames')).toContain(
      'missing-game'
    )
  })

  it('removes a game from the list once it is available again', async () => {
    setProbe(() => Promise.resolve(false))
    await handleNonAvailableGames('back-again', 'legendary')

    setProbe(() => Promise.resolve(true))
    await expect(
      handleNonAvailableGames('back-again', 'legendary')
    ).resolves.toBe(true)
    expect(window.localStorage.getItem('nonAvailableGames')).not.toContain(
      'back-again'
    )
  })
})
