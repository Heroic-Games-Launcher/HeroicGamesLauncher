import type { GameInfo } from 'common/types'

export type ItchioCategoryVisibility = {
  showBundles: boolean
  showFree: boolean
  showSoftware: boolean
}

export function isItchioBundleGame(game: GameInfo): boolean {
  return game.itchio_source === 'bundle'
}

export function isItchioFreeGame(game: GameInfo): boolean {
  return game.itchio_status === 'free'
}

export function isItchioSoftwareGame(game: GameInfo): boolean {
  return (
    game.itchio_classification === 'tool' ||
    game.itchio_classification === 'assets'
  )
}

export function isItchioCategoryGame(game: GameInfo): boolean {
  return (
    isItchioBundleGame(game) ||
    isItchioFreeGame(game) ||
    isItchioSoftwareGame(game)
  )
}

export function passesItchioCategoryToggles(
  game: GameInfo,
  visibility: ItchioCategoryVisibility
): boolean {
  if (isItchioBundleGame(game) && !visibility.showBundles) return false
  if (isItchioFreeGame(game) && !visibility.showFree) return false
  if (isItchioSoftwareGame(game) && !visibility.showSoftware) return false
  return true
}

export function isItchioGameIncluded(
  game: GameInfo,
  storeSelected: boolean,
  visibility: ItchioCategoryVisibility
): boolean {
  if (!passesItchioCategoryToggles(game, visibility)) return false
  return storeSelected || isItchioCategoryGame(game)
}

export function hasItchioBundleGames(library: GameInfo[]): boolean {
  return library.some(isItchioBundleGame)
}

export function hasItchioFreeGames(library: GameInfo[]): boolean {
  return library.some(isItchioFreeGame)
}

export function hasItchioSoftwareGames(library: GameInfo[]): boolean {
  return library.some(isItchioSoftwareGame)
}
