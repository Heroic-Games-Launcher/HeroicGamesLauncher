import type { GameInfo } from 'common/types'
import { compareGameTitles } from '../gameSort'

type Game = Pick<GameInfo, 'title' | 'app_name' | 'overrides'>

const game = (title: string, extra: Partial<Game> = {}): Game => ({
  title,
  app_name: title,
  ...extra
})

const sortedTitles = (games: Game[]) =>
  [...games].sort(compareGameTitles).map((g) => g.title)

describe('compareGameTitles', () => {
  it('ignores a leading "The" only', () => {
    expect(
      sortedTitles([
        game('Wolfenstein'),
        game('The Witcher 3'),
        game('Into the Breach'),
        game('Breathe Easy'),
        game('Theme Hospital'),
        game('Breakout')
      ])
    ).toEqual([
      'Breakout',
      'Breathe Easy',
      'Into the Breach',
      'Theme Hospital',
      'The Witcher 3',
      'Wolfenstein'
    ])
  })

  it('is case-insensitive', () => {
    expect(sortedTitles([game('b game'), game('A game')])).toEqual([
      'A game',
      'b game'
    ])
  })

  it('sorts by the custom title when one is set', () => {
    expect(
      sortedTitles([
        game('Alpha', { overrides: { title: 'Zulu' } }),
        game('Mike')
      ])
    ).toEqual(['Mike', 'Alpha'])
  })

  it('falls back to the app name for cached games without a title', () => {
    expect(
      sortedTitles([game('Mike'), game('', { app_name: 'Charlie' })])
    ).toEqual(['', 'Mike'])
  })
})
