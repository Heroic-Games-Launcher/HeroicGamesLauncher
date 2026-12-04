import { extractZoomScreenshots } from '../parse_screenshots'

describe('extractZoomScreenshots', () => {
  it('reads a screenshots array of plain urls', () => {
    const payload = {
      id: 'abc',
      title: 'Dead Synchronicity',
      screenshots: [
        'https://cdn.zoom-platform.com/games/1/shot-1.jpg',
        'https://cdn.zoom-platform.com/games/1/shot-2.png'
      ]
    }

    expect(extractZoomScreenshots(payload)).toEqual([
      { full: 'https://cdn.zoom-platform.com/games/1/shot-1.jpg' },
      { full: 'https://cdn.zoom-platform.com/games/1/shot-2.png' }
    ])
  })

  it('reads a gallery of objects and is case insensitive', () => {
    const payload = {
      Gallery: [
        { url: 'https://cdn.zoom-platform.com/a.webp' },
        { src: 'https://cdn.zoom-platform.com/b.jpeg' }
      ]
    }

    expect(extractZoomScreenshots(payload).map((shot) => shot.full)).toEqual([
      'https://cdn.zoom-platform.com/a.webp',
      'https://cdn.zoom-platform.com/b.jpeg'
    ])
  })

  it('never returns the poster, cover or logo', () => {
    const payload = {
      poster_url: 'https://cdn.zoom-platform.com/poster.jpg',
      cover: { url: 'https://cdn.zoom-platform.com/cover.jpg' },
      logo: 'https://cdn.zoom-platform.com/logo.png'
    }

    expect(extractZoomScreenshots(payload)).toEqual([])
  })

  it('ignores non https and non image urls', () => {
    const payload = {
      screenshots: [
        'http://cdn.zoom-platform.com/insecure.jpg',
        'https://cdn.zoom-platform.com/page.html',
        'https://cdn.zoom-platform.com/ok.png'
      ]
    }

    expect(extractZoomScreenshots(payload)).toEqual([
      { full: 'https://cdn.zoom-platform.com/ok.png' }
    ])
  })

  it('survives unexpected payloads', () => {
    expect(extractZoomScreenshots(null)).toEqual([])
    expect(extractZoomScreenshots('nope')).toEqual([])
  })
})
