import type { GameInfo } from 'common/types'

export const PRESET_UNCATEGORIZED = 'preset_uncategorized'
export const PRESET_ITCHIO_BUNDLE = 'preset_itchio_bundle'

export const automaticCategoryIds = [PRESET_ITCHIO_BUNDLE]

export function isGameInAutomaticCategory(
  game: GameInfo,
  category: string
): boolean {
  if (category === PRESET_ITCHIO_BUNDLE) {
    return game.itchio_source === 'bundle'
  }

  return false
}

export function hasAutomaticCategory(game: GameInfo): boolean {
  return automaticCategoryIds.some((category) =>
    isGameInAutomaticCategory(game, category)
  )
}
