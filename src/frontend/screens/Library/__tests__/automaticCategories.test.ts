import type { GameInfo } from 'common/types'
import {
  hasAutomaticCategory,
  isGameInAutomaticCategory,
  PRESET_ITCHIO_BUNDLE,
  PRESET_ITCHIO_SOFTWARE,
  PRESET_UNCATEGORIZED
} from '../automaticCategories'

function itchioGame(
  source: GameInfo['itchio_source'],
  classification?: GameInfo['itchio_classification']
): GameInfo {
  return {
    itchio_source: source,
    itchio_classification: classification
  } as GameInfo
}

describe('automatic categories', () => {
  it('puts games owned through an unredeemed bundle in the itch.io bundle category', () => {
    expect(
      isGameInAutomaticCategory(itchioGame('bundle'), PRESET_ITCHIO_BUNDLE)
    ).toBe(true)
    expect(hasAutomaticCategory(itchioGame('bundle'))).toBe(true)
  })

  it('does not group owned, collection or non-itch.io games as bundles', () => {
    expect(
      isGameInAutomaticCategory(itchioGame('owned'), PRESET_ITCHIO_BUNDLE)
    ).toBe(false)
    expect(
      isGameInAutomaticCategory(itchioGame('collection'), PRESET_ITCHIO_BUNDLE)
    ).toBe(false)
    expect(
      isGameInAutomaticCategory(itchioGame(undefined), PRESET_ITCHIO_BUNDLE)
    ).toBe(false)
    expect(hasAutomaticCategory(itchioGame('owned'))).toBe(false)
  })

  it('groups tools and assets in the itch.io software category', () => {
    expect(
      isGameInAutomaticCategory(
        itchioGame('owned', 'tool'),
        PRESET_ITCHIO_SOFTWARE
      )
    ).toBe(true)
    expect(
      isGameInAutomaticCategory(
        itchioGame('owned', 'assets'),
        PRESET_ITCHIO_SOFTWARE
      )
    ).toBe(true)
    expect(hasAutomaticCategory(itchioGame('owned', 'tool'))).toBe(true)
    expect(hasAutomaticCategory(itchioGame('owned', 'assets'))).toBe(true)
  })

  it('does not put other itch.io classifications in the software category', () => {
    for (const classification of [
      'game',
      'game_mod',
      'physical_game',
      'soundtrack',
      'comic',
      'book',
      'other',
      undefined
    ] as const) {
      expect(
        isGameInAutomaticCategory(
          itchioGame('owned', classification),
          PRESET_ITCHIO_SOFTWARE
        )
      ).toBe(false)
    }
  })

  it('ignores regular and special non-automatic categories', () => {
    expect(
      isGameInAutomaticCategory(itchioGame('bundle'), 'Some category')
    ).toBe(false)
    expect(
      isGameInAutomaticCategory(itchioGame('bundle'), PRESET_UNCATEGORIZED)
    ).toBe(false)
  })
})
