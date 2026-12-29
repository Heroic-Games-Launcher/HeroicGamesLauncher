import {
  MAX_SCREENSHOTS,
  buildScreenshots,
  getEpicScreenshots,
  getGogScreenshots,
  getSteamScreenshots,
  getUrlScreenshots,
  isSafeImageUrl
} from '../screenshots'

describe('isSafeImageUrl', () => {
  it('accepts https URLs only', () => {
    expect(isSafeImageUrl('https://cdn.example.com/a.jpg')).toBe(true)
    expect(isSafeImageUrl('http://cdn.example.com/a.jpg')).toBe(false)
    expect(isSafeImageUrl('file:///etc/passwd')).toBe(false)
    expect(isSafeImageUrl('javascript:alert(1)')).toBe(false)
    expect(isSafeImageUrl('not a url')).toBe(false)
    expect(isSafeImageUrl(undefined)).toBe(false)
    expect(isSafeImageUrl(42)).toBe(false)
  })
})

describe('buildScreenshots', () => {
  it('drops unsafe and duplicated entries and keeps safe thumbnails', () => {
    expect(
      buildScreenshots([
        { full: 'https://a/1.jpg', thumbnail: 'https://a/1-small.jpg' },
        { full: 'https://a/1.jpg' },
        { full: 'file:///secret.jpg' },
        { full: 'https://a/2.jpg', thumbnail: 'javascript:alert(1)' }
      ])
    ).toEqual([
      { full: 'https://a/1.jpg', thumbnail: 'https://a/1-small.jpg' },
      { full: 'https://a/2.jpg' }
    ])
  })

  it(`keeps at most ${MAX_SCREENSHOTS} screenshots`, () => {
    const candidates = Array.from({ length: 30 }, (_, index) => ({
      full: `https://a/${index}.jpg`
    }))
    expect(buildScreenshots(candidates)).toHaveLength(MAX_SCREENSHOTS)
  })
})

describe('getGogScreenshots', () => {
  it('fills the formatter template with full and thumbnail sizes', () => {
    const gamesData = {
      _embedded: {
        screenshots: [
          {
            _links: {
              self: {
                href: 'https://images.gog-statics.com/abc_{formatter}.jpg'
              }
            }
          },
          { _links: { self: { href: 'https://images.gog-statics.com/x.jpg' } } }
        ]
      }
    }

    expect(getGogScreenshots(gamesData)).toEqual([
      {
        full: 'https://images.gog-statics.com/abc_1600.jpg',
        thumbnail:
          'https://images.gog-statics.com/abc_product_card_screenshot_748.jpg'
      }
    ])
  })

  it('returns an empty list for missing or malformed data', () => {
    expect(getGogScreenshots(null)).toEqual([])
    expect(getGogScreenshots({ _embedded: { screenshots: 'oops' } })).toEqual(
      []
    )
  })
})

describe('getEpicScreenshots', () => {
  it('prefers still images over trailer thumbnails', () => {
    const carousel = {
      items: [
        { image: {}, video: { recipes: '{}' } },
        {
          image: { src: 'https://cdn2.unrealengine.com/trailer.jpg' },
          video: { recipes: '{}' }
        },
        { image: { src: 'https://cdn2.unrealengine.com/still.jpg' } }
      ]
    }

    expect(getEpicScreenshots(carousel)).toEqual([
      { full: 'https://cdn2.unrealengine.com/still.jpg' }
    ])
  })

  it('falls back to trailer thumbnails when there are no stills', () => {
    const carousel = {
      items: [
        {
          image: { src: 'https://cdn2.unrealengine.com/trailer.jpg' },
          video: { recipes: '{}' }
        }
      ]
    }

    expect(getEpicScreenshots(carousel)).toEqual([
      { full: 'https://cdn2.unrealengine.com/trailer.jpg' }
    ])
  })

  it('returns an empty list without a carousel', () => {
    expect(getEpicScreenshots(undefined)).toEqual([])
  })
})

describe('getSteamScreenshots', () => {
  it('maps full and thumbnail paths', () => {
    expect(
      getSteamScreenshots([
        {
          id: 0,
          path_thumbnail: 'https://shared.steamstatic.com/ss.600x338.jpg',
          path_full: 'https://shared.steamstatic.com/ss.1920x1080.jpg'
        }
      ])
    ).toEqual([
      {
        full: 'https://shared.steamstatic.com/ss.1920x1080.jpg',
        thumbnail: 'https://shared.steamstatic.com/ss.600x338.jpg'
      }
    ])
  })
})

describe('getUrlScreenshots', () => {
  it('maps plain URL lists', () => {
    expect(
      getUrlScreenshots(['https://m.media-amazon.com/a.jpg', 'bad'])
    ).toEqual([{ full: 'https://m.media-amazon.com/a.jpg' }])
  })

  it('returns an empty list for non arrays', () => {
    expect(getUrlScreenshots(undefined)).toEqual([])
  })
})
