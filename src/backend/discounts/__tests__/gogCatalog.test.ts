/* eslint-disable @typescript-eslint/unbound-method -- axios mock assertions */
import axios from 'axios'
import type {
  CatalogLocaleSettings,
  CatalogProduct
} from 'common/types/discounts'

jest.mock('axios')
jest.mock('electron', () => ({
  app: { getVersion: () => '3.0.0-test' }
}))
jest.mock('backend/logger', () => ({
  logError: jest.fn(),
  logInfo: jest.fn(),
  logWarning: jest.fn(),
  LogPrefix: { Backend: 'Backend' }
}))

import { buildGogSearchUrl, searchGogDiscounts } from '../gogCatalog'

const mockedAxios = axios as jest.Mocked<typeof axios>

const locale: CatalogLocaleSettings = {
  countryCode: 'US',
  locale: 'en-US',
  currencyCode: 'USD'
}

const makeProduct = (id: string, title: string) =>
  ({
    id,
    title,
    storeLink: `https://www.gog.com/game/${id}`,
    productType: 'game',
    price: {
      final: '$9.99',
      base: '$19.99',
      discount: '-50%',
      finalMoney: { amount: '9.99', currency: 'USD' },
      baseMoney: { amount: '19.99', currency: 'USD' }
    }
  }) as CatalogProduct

const catalogPage = (products: CatalogProduct[], pages = 1) => ({
  data: { pages, productCount: products.length, products }
})

describe('GOG catalog search', () => {
  beforeEach(() => {
    mockedAxios.get.mockReset()
  })

  it('builds a discounted catalog search URL with the query and locale', () => {
    const url = new URL(buildGogSearchUrl('neva', 2, locale, true))

    expect(url.origin + url.pathname).toBe('https://catalog.gog.com/v1/catalog')
    expect(url.searchParams.get('query')).toBe('neva')
    expect(url.searchParams.get('discounted')).toBe('eq:true')
    expect(url.searchParams.get('page')).toBe('2')
    expect(url.searchParams.get('countryCode')).toBe('US')
    expect(url.searchParams.get('currencyCode')).toBe('USD')
    expect(url.searchParams.get('locale')).toBe('en-US')
    expect(url.searchParams.get('hideOwned')).toBe('true')
  })

  it('returns discounted games from the catalog search, including ones outside the preloaded top', async () => {
    const neva = makeProduct('1980594794', 'Neva')
    mockedAxios.get.mockResolvedValueOnce(catalogPage([neva]))

    const results = await searchGogDiscounts('neva', locale, false, undefined)

    expect(results).toEqual([neva])
    expect(mockedAxios.get).toHaveBeenCalledTimes(1)
    const url = new URL(mockedAxios.get.mock.calls[0][0])
    expect(url.searchParams.get('query')).toBe('neva')
    expect(url.searchParams.get('discounted')).toBe('eq:true')
  })

  it('skips the request for a blank query', async () => {
    await expect(
      searchGogDiscounts('   ', locale, false, undefined)
    ).resolves.toEqual([])
    expect(mockedAxios.get).not.toHaveBeenCalled()
  })

  it('dedupes products repeated across search pages', async () => {
    const neva = makeProduct('neva', 'Neva')
    const prologue = makeProduct('prologue', 'Neva: Prologue')
    mockedAxios.get
      .mockResolvedValueOnce(catalogPage([neva], 2))
      .mockResolvedValueOnce(catalogPage([neva, prologue], 2))

    const results = await searchGogDiscounts('neva', locale, false, undefined)

    expect(results.map((p) => p.id)).toEqual(['neva', 'prologue'])
    expect(mockedAxios.get).toHaveBeenCalledTimes(2)
  })

  it('caps search pagination instead of crawling the whole catalog', async () => {
    const neva = makeProduct('neva', 'Neva')
    mockedAxios.get
      .mockResolvedValueOnce(catalogPage([neva], 194))
      .mockResolvedValue(catalogPage([]))

    await searchGogDiscounts('neva', locale, false, undefined)

    expect(mockedAxios.get).toHaveBeenCalledTimes(10)
  })
})
