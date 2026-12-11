import type { GameInfo } from 'common/types'

export const PRESET_UNCATEGORIZED = 'preset_uncategorized'
export const PRESET_ITCHIO_BUNDLE = 'preset_itchio_bundle'
export const PRESET_ITCHIO_SOFTWARE = 'preset_itchio_software'

export const automaticCategoryIds = [
  PRESET_ITCHIO_BUNDLE,
  PRESET_ITCHIO_SOFTWARE
]

export function isGameInAutomaticCategory(
  game: GameInfo,
  category: string
): boolean {
  if (category === PRESET_ITCHIO_BUNDLE) {
    return game.itchio_source === 'bundle'
  }

  if (category === PRESET_ITCHIO_SOFTWARE) {
    return (
      game.itchio_classification === 'tool' ||
      game.itchio_classification === 'assets'
    )
  }

  return false
}

export function hasAutomaticCategory(game: GameInfo): boolean {
  return automaticCategoryIds.some((category) =>
    isGameInAutomaticCategory(game, category)
  )
}
