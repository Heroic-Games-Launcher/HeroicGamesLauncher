import type { CatalogProduct } from 'common/types/discounts'
import { mergeGogSearchResults } from '../helpers'

const makeProduct = (id: string, title: string, discount = '-50%') =>
  ({
    id,
    title,
    storeLink: `https://www.gog.com/game/${id}`,
    productType: 'game',
    price: {
      final: '$9.99',
      base: '$19.99',
      discount,
      finalMoney: { amount: '9.99', currency: 'USD' },
      baseMoney: { amount: '19.99', currency: 'USD' }
    }
  }) as CatalogProduct

describe('mergeGogSearchResults', () => {
  const preloaded = [
    makeProduct('cyberpunk', 'Cyberpunk 2077: Ultimate Edition', '-60%'),
    makeProduct('witcher', 'The Witcher 3: Wild Hunt — Remastered', '-60%')
  ]

  // Neva (-50%) is outside GOG's top trending 1,440 discounts, so it is not in
  // the preloaded list but does come back from the catalog search endpoint.
  const neva = makeProduct('neva', 'Neva', '-50%')

  it('adds a discounted game found only by the query search', () => {
    const merged = mergeGogSearchResults(
      preloaded,
      [neva, makeProduct('nova', 'Nova Roma', '-30%')],
      'neva'
    )

    expect(merged.map((p) => p.id)).toEqual(['cyberpunk', 'witcher', 'neva'])
    expect(merged.find((p) => p.id === 'neva')?.price.discount).toBe('-50%')
  })

  it('matches the query case-insensitively and trims whitespace', () => {
    const merged = mergeGogSearchResults(preloaded, [neva], '  NEVA  ')

    expect(merged.some((p) => p.id === 'neva')).toBe(true)
  })

  it('dedupes results already present in the preloaded list', () => {
    const merged = mergeGogSearchResults(
      preloaded,
      [preloaded[0], neva],
      'neva'
    )

    expect(merged.filter((p) => p.id === 'cyberpunk')).toHaveLength(1)
    expect(merged.map((p) => p.id)).toEqual(['cyberpunk', 'witcher', 'neva'])
  })

  it('returns the local list unchanged when the query is empty', () => {
    expect(mergeGogSearchResults(preloaded, [neva], '   ')).toBe(preloaded)
  })

  it('falls back to the local list when the search returns nothing', () => {
    expect(mergeGogSearchResults(preloaded, [], 'neva')).toBe(preloaded)
  })
})
