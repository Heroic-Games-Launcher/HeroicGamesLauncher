import type { GameInfo } from 'common/types'
import {
  isItchioBundleGame,
  isItchioSoftwareGame,
  matchesItchioFilters
} from '../itchioFilters'

function itchioGame(
  source?: GameInfo['itchio_source'],
  classification?: GameInfo['itchio_classification']
): GameInfo {
  return {
    itchio_source: source,
    itchio_classification: classification
  } as GameInfo
}

describe('itch.io filters', () => {
  it('identifies bundle games by their source', () => {
    expect(isItchioBundleGame(itchioGame('bundle'))).toBe(true)
    expect(isItchioBundleGame(itchioGame('owned'))).toBe(false)
    expect(isItchioBundleGame(itchioGame('collection'))).toBe(false)
    expect(isItchioBundleGame(itchioGame(undefined))).toBe(false)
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

  it('hides bundles and software by default', () => {
    expect(
      matchesItchioFilters(itchioGame('owned', 'game'), false, false)
    ).toBe(true)
    expect(matchesItchioFilters(itchioGame(undefined), false, false)).toBe(true)
    expect(matchesItchioFilters(itchioGame('bundle'), false, false)).toBe(false)
    expect(
      matchesItchioFilters(itchioGame('owned', 'tool'), false, false)
    ).toBe(false)
  })

  it('shows only bundles when the bundle filter is on', () => {
    expect(matchesItchioFilters(itchioGame('bundle'), true, false)).toBe(true)
    expect(matchesItchioFilters(itchioGame('owned', 'game'), true, false)).toBe(
      false
    )
    expect(
      matchesItchioFilters(itchioGame('bundle', 'tool'), true, false)
    ).toBe(false)
  })

  it('shows only software when the software filter is on', () => {
    expect(
      matchesItchioFilters(itchioGame('owned', 'assets'), false, true)
    ).toBe(true)
    expect(matchesItchioFilters(itchioGame('owned', 'game'), false, true)).toBe(
      false
    )
  })

  it('intersects both filters', () => {
    expect(matchesItchioFilters(itchioGame('bundle', 'tool'), true, true)).toBe(
      true
    )
    expect(matchesItchioFilters(itchioGame('bundle'), true, true)).toBe(false)
    expect(matchesItchioFilters(itchioGame('owned', 'tool'), true, true)).toBe(
      false
    )
  })
})
