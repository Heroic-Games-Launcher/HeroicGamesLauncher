import { stoppedGameStatus, stopNeedsWineShutdown } from '../stop'

describe('zoom stop', () => {
  it('only shuts Wine down for non-native launches', () => {
    expect(stopNeedsWineShutdown(false)).toBe(true)
    expect(stopNeedsWineShutdown(true)).toBe(false)
  })

  it('clears the playing state for the right game', () => {
    expect(stoppedGameStatus('zoom-1')).toEqual({
      appName: 'zoom-1',
      runner: 'zoom',
      status: 'done'
    })
  })
})
