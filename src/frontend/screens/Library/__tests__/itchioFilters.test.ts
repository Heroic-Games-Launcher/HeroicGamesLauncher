import type { GameInfo } from 'common/types'
import {
  hasItchioBundleGames,
  hasItchioFreeGames,
  hasItchioSoftwareGames,
  isItchioBundleGame,
  isItchioCategoryGame,
  isItchioFreeGame,
  isItchioGameIncluded,
  isItchioSoftwareGame,
  passesItchioCategoryToggles,
  type ItchioCategoryVisibility
} from '../itchioFilters'

const allOff: ItchioCategoryVisibility = {
  showBundles: false,
  showFree: false,
  showSoftware: false
}
const allOn: ItchioCategoryVisibility = {
  showBundles: true,
  showFree: true,
  showSoftware: true
}
const bundlesOnly: ItchioCategoryVisibility = {
  showBundles: true,
  showFree: false,
  showSoftware: false
}
const freeOnly: ItchioCategoryVisibility = {
  showBundles: false,
  showFree: true,
  showSoftware: false
}
const softwareOnly: ItchioCategoryVisibility = {
  showBundles: false,
  showFree: false,
  showSoftware: true
}

const otherStoreGame = { app_name: 'steam-game', runner: 'steam' } as GameInfo
const ownedNormalGame = itchioGame('owned', 'game', 'owned')
const collectionUnownedGame = itchioGame('collection', 'game', 'unowned')

function itchioGame(
  source?: GameInfo['itchio_source'],
  classification?: GameInfo['itchio_classification'],
  status?: GameInfo['itchio_status']
): GameInfo {
  return {
    itchio_source: source,
    itchio_classification: classification,
    itchio_status: status
  } as GameInfo
}

describe('itch.io filters', () => {
  it('identifies bundle games by their source', () => {
    expect(isItchioBundleGame(itchioGame('bundle'))).toBe(true)
    expect(isItchioBundleGame(itchioGame('owned'))).toBe(false)
    expect(isItchioBundleGame(itchioGame('collection'))).toBe(false)
    expect(isItchioBundleGame(itchioGame(undefined))).toBe(false)
  })

  it('identifies free games by their status', () => {
    expect(isItchioFreeGame(itchioGame('owned', 'game', 'free'))).toBe(true)
    expect(isItchioFreeGame(itchioGame('owned', 'game', 'owned'))).toBe(false)
    expect(isItchioFreeGame(itchioGame('owned', 'game', 'unowned'))).toBe(false)
    expect(isItchioFreeGame(itchioGame('owned', 'game', undefined))).toBe(false)
  })

  it('identifies software by tool and asset classifications', () => {
    expect(isItchioSoftwareGame(itchioGame('owned', 'tool'))).toBe(true)
    expect(isItchioSoftwareGame(itchioGame('owned', 'assets'))).toBe(true)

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
      expect(isItchioSoftwareGame(itchioGame('owned', classification))).toBe(
        false
      )
    }
  })

  it('identifies any itch.io category game', () => {
    expect(isItchioCategoryGame(ownedNormalGame)).toBe(false)
    expect(isItchioCategoryGame(collectionUnownedGame)).toBe(false)
    expect(isItchioCategoryGame(otherStoreGame)).toBe(false)
    expect(isItchioCategoryGame(itchioGame('bundle'))).toBe(true)
    expect(isItchioCategoryGame(itchioGame('owned', 'game', 'free'))).toBe(true)
    expect(isItchioCategoryGame(itchioGame('owned', 'tool'))).toBe(true)
    expect(isItchioCategoryGame(itchioGame('owned', 'assets'))).toBe(true)
  })

  it('never hides games from other stores or normal itch.io games', () => {
    expect(passesItchioCategoryToggles(otherStoreGame, allOff)).toBe(true)
    expect(passesItchioCategoryToggles(otherStoreGame, allOn)).toBe(true)
    expect(passesItchioCategoryToggles(ownedNormalGame, allOff)).toBe(true)
    expect(passesItchioCategoryToggles(collectionUnownedGame, allOff)).toBe(
      true
    )
  })

  it('hides each category unless its toggle is on', () => {
    const bundle = itchioGame('bundle')
    expect(passesItchioCategoryToggles(bundle, allOff)).toBe(false)
    expect(passesItchioCategoryToggles(bundle, bundlesOnly)).toBe(true)
    expect(passesItchioCategoryToggles(bundle, freeOnly)).toBe(false)
    expect(passesItchioCategoryToggles(bundle, softwareOnly)).toBe(false)

    const free = itchioGame('owned', 'game', 'free')
    expect(passesItchioCategoryToggles(free, allOff)).toBe(false)
    expect(passesItchioCategoryToggles(free, freeOnly)).toBe(true)
    expect(passesItchioCategoryToggles(free, bundlesOnly)).toBe(false)
    expect(passesItchioCategoryToggles(free, softwareOnly)).toBe(false)

    const tool = itchioGame('owned', 'tool', 'owned')
    expect(passesItchioCategoryToggles(tool, allOff)).toBe(false)
    expect(passesItchioCategoryToggles(tool, softwareOnly)).toBe(true)
    expect(passesItchioCategoryToggles(tool, bundlesOnly)).toBe(false)
    expect(passesItchioCategoryToggles(tool, freeOnly)).toBe(false)

    const assets = itchioGame('owned', 'assets', 'owned')
    expect(passesItchioCategoryToggles(assets, softwareOnly)).toBe(true)
  })

  it('requires every matching category toggle for combined categories', () => {
    const bundleTool = itchioGame('bundle', 'tool', 'owned')
    expect(passesItchioCategoryToggles(bundleTool, bundlesOnly)).toBe(false)
    expect(passesItchioCategoryToggles(bundleTool, softwareOnly)).toBe(false)
    expect(passesItchioCategoryToggles(bundleTool, allOn)).toBe(true)

    const freeAssets = itchioGame('owned', 'assets', 'free')
    expect(passesItchioCategoryToggles(freeAssets, freeOnly)).toBe(false)
    expect(passesItchioCategoryToggles(freeAssets, softwareOnly)).toBe(false)
    expect(passesItchioCategoryToggles(freeAssets, allOn)).toBe(true)
  })

  it('keeps normal games out while itch.io is unselected', () => {
    expect(isItchioGameIncluded(ownedNormalGame, false, allOn)).toBe(false)
    expect(isItchioGameIncluded(collectionUnownedGame, false, allOn)).toBe(
      false
    )
  })

  it('adds category games while itch.io is unselected only when their toggle is on', () => {
    const bundle = itchioGame('bundle')
    const free = itchioGame('owned', 'game', 'free')
    const software = itchioGame('owned', 'tool', 'owned')

    expect(isItchioGameIncluded(bundle, false, allOff)).toBe(false)
    expect(isItchioGameIncluded(bundle, false, bundlesOnly)).toBe(true)
    expect(isItchioGameIncluded(bundle, false, freeOnly)).toBe(false)
    expect(isItchioGameIncluded(bundle, false, softwareOnly)).toBe(false)

    expect(isItchioGameIncluded(free, false, allOff)).toBe(false)
    expect(isItchioGameIncluded(free, false, freeOnly)).toBe(true)
    expect(isItchioGameIncluded(free, false, bundlesOnly)).toBe(false)
    expect(isItchioGameIncluded(free, false, softwareOnly)).toBe(false)

    expect(isItchioGameIncluded(software, false, allOff)).toBe(false)
    expect(isItchioGameIncluded(software, false, softwareOnly)).toBe(true)
    expect(isItchioGameIncluded(software, false, bundlesOnly)).toBe(false)
    expect(isItchioGameIncluded(software, false, freeOnly)).toBe(false)

    expect(
      isItchioGameIncluded(itchioGame('bundle', 'tool'), false, allOn)
    ).toBe(true)
    expect(
      isItchioGameIncluded(itchioGame('bundle', 'tool'), false, bundlesOnly)
    ).toBe(false)
    expect(
      isItchioGameIncluded(
        itchioGame('owned', 'assets', 'free'),
        false,
        freeOnly
      )
    ).toBe(false)
    expect(
      isItchioGameIncluded(itchioGame('owned', 'assets', 'free'), false, allOn)
    ).toBe(true)
  })

  it('includes normal games while itch.io is selected and hides disabled categories', () => {
    expect(isItchioGameIncluded(ownedNormalGame, true, allOff)).toBe(true)
    expect(isItchioGameIncluded(collectionUnownedGame, true, allOff)).toBe(true)

    const bundle = itchioGame('bundle')
    const free = itchioGame('owned', 'game', 'free')
    const software = itchioGame('owned', 'assets', 'owned')

    expect(isItchioGameIncluded(bundle, true, allOff)).toBe(false)
    expect(isItchioGameIncluded(bundle, true, bundlesOnly)).toBe(true)
    expect(isItchioGameIncluded(free, true, allOff)).toBe(false)
    expect(isItchioGameIncluded(free, true, freeOnly)).toBe(true)
    expect(isItchioGameIncluded(software, true, allOff)).toBe(false)
    expect(isItchioGameIncluded(software, true, softwareOnly)).toBe(true)

    expect(
      isItchioGameIncluded(itchioGame('bundle', 'tool'), true, allOn)
    ).toBe(true)
    expect(
      isItchioGameIncluded(itchioGame('bundle', 'tool'), true, bundlesOnly)
    ).toBe(false)
    expect(
      isItchioGameIncluded(itchioGame('owned', 'tool', 'free'), true, allOn)
    ).toBe(true)
    expect(
      isItchioGameIncluded(itchioGame('owned', 'tool', 'free'), true, freeOnly)
    ).toBe(false)

    expect(isItchioGameIncluded(otherStoreGame, true, allOff)).toBe(true)
  })

  it('detects available itch.io categories in a library', () => {
    const library = [
      ownedNormalGame,
      itchioGame('bundle'),
      itchioGame('owned', 'game', 'free'),
      itchioGame('owned', 'tool', 'owned')
    ]

    expect(hasItchioBundleGames(library)).toBe(true)
    expect(hasItchioFreeGames(library)).toBe(true)
    expect(hasItchioSoftwareGames(library)).toBe(true)

    const normalOnly = [ownedNormalGame, collectionUnownedGame, otherStoreGame]
    expect(hasItchioBundleGames(normalOnly)).toBe(false)
    expect(hasItchioFreeGames(normalOnly)).toBe(false)
    expect(hasItchioSoftwareGames(normalOnly)).toBe(false)

    expect(hasItchioBundleGames([])).toBe(false)
    expect(hasItchioFreeGames([])).toBe(false)
    expect(hasItchioSoftwareGames([])).toBe(false)
  })
})
