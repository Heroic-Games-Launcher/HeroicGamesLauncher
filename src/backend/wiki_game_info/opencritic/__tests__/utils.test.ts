import { parseOpenCriticScore, parseSitemapIndex, slugForTitle } from '../utils'

jest.mock('backend/cache', () => ({
  __esModule: true,
  default: class {
    get() {
      return undefined
    }
    set() {
      /* noop */
    }
  }
}))
jest.mock('backend/logger')
jest.mock('backend/utils', () => ({ axiosClient: { get: jest.fn() } }))

const SITEMAP = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://opencritic.com/game/12081/valheim</loc>
  </url>
  <url>
    <loc>https://opencritic.com/game/12081/valheim/media</loc>
  </url>
  <url>
    <loc>https://opencritic.com/game/12081/valheim/reviews</loc>
  </url>
  <url>
    <loc>https://opencritic.com/game/27/tropico-5</loc>
  </url>
</urlset>`

const GAME_PAGE = `
  <div class="score-orb">
    <app-score-orb><div class="inner-orb"> 90 </div></app-score-orb>
    <p class="mt-2">Top Critic Average</p>
  </div>
  <div class="score-orb">
    <app-score-orb><div class="inner-orb"> 80 </div></app-score-orb>
    <p class="mt-2">Player Rating</p>
  </div>
`

describe('parseSitemapIndex', () => {
  it('keeps only the game pages', () => {
    expect(parseSitemapIndex(SITEMAP)).toEqual({
      valheim: 12081,
      'tropico-5': 27
    })
  })

  it('ignores a payload without entries', () => {
    expect(parseSitemapIndex('<urlset></urlset>')).toEqual({})
  })
})

describe('parseOpenCriticScore', () => {
  it('reads the Top Critic Average, not the player rating', () => {
    expect(parseOpenCriticScore(GAME_PAGE, 12081, 'valheim')).toEqual({
      score: '90',
      urlid: '12081/valheim'
    })
  })

  it('returns an empty score when the game has no average yet', () => {
    expect(
      parseOpenCriticScore('<html><body>Nothing here</body></html>', 1, 'x')
    ).toEqual({ score: '', urlid: '' })
  })
})

describe('slugForTitle', () => {
  it('builds the slug used by opencritic.com', () => {
    expect(slugForTitle('The Witcher 3: Wild Hunt')).toBe(
      'the-witcher-3-wild-hunt'
    )
    expect(slugForTitle('Pokémon Écarlate')).toBe('pokemon-ecarlate')
  })

  it('drops apostrophes instead of splitting the word', () => {
    expect(slugForTitle("Baldur's Gate 3")).toBe('baldurs-gate-3')
    expect(slugForTitle('Death Stranding Director’s Cut')).toBe(
      'death-stranding-directors-cut'
    )
  })
})
