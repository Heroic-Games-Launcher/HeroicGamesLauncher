import type { GameInfo } from 'common/types'
import {
  hasAutomaticCategory,
  isGameInAutomaticCategory,
  PRESET_ITCHIO_BUNDLE,
  PRESET_UNCATEGORIZED
} from '../automaticCategories'

function itchioGame(source: GameInfo['itchio_source']): GameInfo {
  return { itchio_source: source } as GameInfo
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

  it('ignores regular and special non-automatic categories', () => {
    expect(
      isGameInAutomaticCategory(itchioGame('bundle'), 'Some category')
    ).toBe(false)
    expect(
      isGameInAutomaticCategory(itchioGame('bundle'), PRESET_UNCATEGORIZED)
    ).toBe(false)
  })
})
