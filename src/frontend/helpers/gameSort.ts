import type { GameInfo } from 'common/types'

type SortableGame = Pick<GameInfo, 'title' | 'app_name' | 'overrides'>

// Cached games can lack a title
const getSortTitle = (game: SortableGame) =>
  (game.overrides?.title || game.title || game.app_name || '')
    .replace(/^the\s+/i, '')
    .toUpperCase()

export const compareGameTitles = (a: SortableGame, b: SortableGame) =>
  getSortTitle(a).localeCompare(getSortTitle(b))
