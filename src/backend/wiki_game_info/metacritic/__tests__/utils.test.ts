import { parseMetacriticScore } from '../utils'

jest.mock('backend/cache', () => ({
  __esModule: true,
  default: class {
    get() {
      return undefined
    }
    set() {
      /* noop */
    }
  }
}))
jest.mock('backend/logger')
jest.mock('backend/utils', () => ({ axiosClient: { get: jest.fn() } }))

describe('parseMetacriticScore', () => {
  it('uses the score and slug of the exact match', () => {
    const items = [
      {
        title: 'Hades II',
        slug: 'hades-ii',
        criticScoreSummary: { score: 95 }
      },
      { title: 'Hades', slug: 'hades', criticScoreSummary: { score: 93 } }
    ]

    expect(parseMetacriticScore(items, 'Hades')).toEqual({
      score: '93',
      urlid: 'hades'
    })
  })

  it('accepts the game when it comes back with an edition suffix', () => {
    const items = [
      {
        title: 'Disco Elysium: The Final Cut',
        slug: 'disco-elysium-the-final-cut',
        criticScoreSummary: { score: 97 }
      }
    ]

    expect(parseMetacriticScore(items, 'Disco Elysium').score).toBe('97')
  })

  it('ignores games without a score', () => {
    const items = [
      { title: 'Hades', slug: 'hades', criticScoreSummary: { score: null } }
    ]

    expect(parseMetacriticScore(items, 'Hades')).toEqual({
      score: '',
      urlid: ''
    })
  })

  it('rejects a different game', () => {
    const items = [
      { title: 'Hades II', slug: 'hades-ii', criticScoreSummary: { score: 95 } }
    ]

    expect(parseMetacriticScore(items, 'Hades')).toEqual({
      score: '',
      urlid: ''
    })
  })

  it('handles an empty result list', () => {
    expect(parseMetacriticScore([], 'Hades')).toEqual({ score: '', urlid: '' })
  })
})
