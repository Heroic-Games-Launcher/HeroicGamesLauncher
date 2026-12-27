import type { GameInfo } from 'common/types'

export function isItchioBundleGame(game: GameInfo): boolean {
  return game.itchio_source === 'bundle'
}

export function isItchioSoftwareGame(game: GameInfo): boolean {
  return (
    game.itchio_classification === 'tool' ||
    game.itchio_classification === 'assets'
  )
}

export function matchesItchioFilters(
  game: GameInfo,
  showBundlesOnly: boolean,
  showItchioSoftwareOnly: boolean
): boolean {
  return (
    isItchioBundleGame(game) === showBundlesOnly &&
    isItchioSoftwareGame(game) === showItchioSoftwareOnly
  )
}
