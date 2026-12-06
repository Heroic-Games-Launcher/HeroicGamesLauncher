import { offersToCatalog } from '../dlc_catalog'

jest.mock('backend/utils', () => ({ axiosClient: {} }))
jest.mock('backend/logger', () => ({ logWarning: jest.fn(), LogPrefix: {} }))

describe('offersToCatalog', () => {
  it('keeps add-ons and drops currency', () => {
    const catalog = offersToCatalog([
      {
        id: 'a',
        title: 'Expansion',
        offerType: 'DLC',
        urlSlug: 'fallback-slug',
        keyImages: [
          { type: 'Thumbnail', url: 'https://cdn.invalid/thumb' },
          { type: 'OfferImageWide', url: 'https://cdn.invalid/wide' }
        ],
        offerMappings: [{ pageSlug: 'game--expansion', pageType: 'offer' }]
      },
      { id: 'b', title: '500 Credits', offerType: 'VIRTUAL_CURRENCY' },
      { id: 'c', title: 'Soundtrack', offerType: 'OTHERS', urlSlug: 'ost' }
    ])
    expect(catalog).toEqual([
      {
        app_name: 'a',
        title: 'Expansion',
        imageUrl: 'https://cdn.invalid/wide?resize=1&w=360',
        imageFallbackUrl: 'https://cdn.invalid/wide',
        storeUrl: 'https://store.epicgames.com/p/game--expansion'
      },
      {
        app_name: 'c',
        title: 'Soundtrack',
        imageUrl: undefined,
        imageFallbackUrl: undefined,
        storeUrl: 'https://store.epicgames.com/p/ost'
      }
    ])
  })
})
