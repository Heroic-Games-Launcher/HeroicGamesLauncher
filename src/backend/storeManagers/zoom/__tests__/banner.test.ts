import { showZoomLibraryBanner } from 'common/zoomBanner'

describe('zoom graduation banner', () => {
  it('needs a connected account and at least one Zoom game', () => {
    expect(showZoomLibraryBanner(undefined, 1)).toBe(false)
    expect(showZoomLibraryBanner('player', 0)).toBe(false)
    expect(showZoomLibraryBanner('player', 1)).toBe(true)
  })

  it('handles a missing count like an empty library', () => {
    expect(showZoomLibraryBanner('player')).toBe(false)
    expect(showZoomLibraryBanner('player', undefined)).toBe(false)
  })
})
