import { GameScoreInfo } from 'common/types'
import { axiosClient } from 'backend/utils'
import CacheStore from 'backend/cache'
import { logWarning, LogPrefix } from 'backend/logger'
import { normalizeTitle } from 'backend/utils/title_match'

const BASE_URL = 'https://opencritic.com'
const SITEMAP_URLS = [1, 2, 3, 4, 5].map(
  (page) => `${BASE_URL}/sitemap_games_${page}.xml`
)

const EMPTY_SCORE: GameScoreInfo = { score: '', urlid: '' }

/** slug -> game id, built from the public sitemaps. */
type OpenCriticIndex = Record<string, number>

const indexCache = new CacheStore<OpenCriticIndex>(
  'opencritic_index',
  60 * 24 * 7
)
const scoreCache = new CacheStore<GameScoreInfo>(
  'opencritic_scores',
  60 * 24 * 7
)

let indexBuild: Promise<void> | null = null

/**
 * OpenCritic builds its slugs by dropping apostrophes instead of replacing them
 * with a space, so `Baldur's Gate 3` is `baldurs-gate-3`. Normalizing first
 * would produce `baldur-s-gate-3` and the lookup would miss.
 */
export function slugForTitle(title: string): string {
  const withoutApostrophes = title.replaceAll(/['‘’ʼ`´]/g, '')

  return normalizeTitle(withoutApostrophes).replaceAll(' ', '-')
}

/**
 * Reads a `sitemap_games_N.xml` payload into `slug -> id`.
 *
 * Each game has three entries (`/game/{id}/{slug}`, `.../media` and
 * `.../reviews`); only the game page is kept.
 */
export function parseSitemapIndex(xml: string): OpenCriticIndex {
  const index: OpenCriticIndex = {}

  for (const match of xml.matchAll(
    /<loc>https:\/\/opencritic\.com\/game\/(\d+)\/([^<]+)<\/loc>/g
  )) {
    const [, id, rawSlug] = match
    if (/\/(media|reviews)$/.test(rawSlug)) {
      continue
    }
    index[rawSlug] = Number(id)
  }

  return index
}

export function parseOpenCriticScore(
  html: string,
  id: number,
  slug: string
): GameScoreInfo {
  const score =
    /<div[^>]*class="inner-orb"[^>]*>\s*(\d{1,3})\s*<\/div>[\s\S]{0,600}?Top Critic Average/.exec(
      html
    )?.[1]

  if (!score) {
    return EMPTY_SCORE
  }

  return { score, urlid: `${id}/${slug}` }
}

/**
 * OpenCritic's API is behind RapidAPI since 2026, so there is no keyless way to
 * search for a game id. The sitemaps list every game as `/game/{id}/{slug}` and
 * are public, so we index them once a week and look the slug up locally.
 */
async function buildIndex(): Promise<void> {
  const index: OpenCriticIndex = {}

  for (const url of SITEMAP_URLS) {
    const { data } = await axiosClient.get<string>(url, {
      responseType: 'text'
    })

    Object.assign(index, parseSitemapIndex(String(data)))
  }

  if (Object.keys(index).length > 0) {
    indexCache.set('index', index)
  }
}

function ensureIndex(): void {
  if (indexBuild) {
    return
  }

  indexBuild = buildIndex()
    .catch((error) => {
      logWarning(
        ['Unable to build the OpenCritic index', error],
        LogPrefix.ExtraGameInfo
      )
    })
    .finally(() => {
      indexBuild = null
    })
}

/**
 * OpenCritic score for a game.
 *
 * The index takes a while to build on a cold cache, so the first lookup kicks
 * it off in the background and reports "no score" instead of stalling the game
 * page. The next lookup (the scores are not cached together with the wiki info)
 * finds the game.
 */
export async function getOpenCriticScore(
  title: string
): Promise<GameScoreInfo> {
  if (!title.trim()) {
    return EMPTY_SCORE
  }

  const cached = scoreCache.get(title)
  if (cached) {
    return cached
  }

  const index = indexCache.get('index')
  if (!index) {
    ensureIndex()
    return EMPTY_SCORE
  }

  const slug = slugForTitle(title)
  const id = index[slug]
  if (!id) {
    return EMPTY_SCORE
  }

  try {
    // The id alone is not enough: /game/{id} returns 404, the slug is required.
    const { data } = await axiosClient.get<string>(
      `${BASE_URL}/game/${id}/${slug}`,
      { responseType: 'text', headers: { Accept: 'text/html' } }
    )

    const result = parseOpenCriticScore(String(data), id, slug)

    if (result.score) {
      scoreCache.set(title, result)
    }

    return result
  } catch (error) {
    logWarning(
      [`Unable to read the OpenCritic score for ${title}`, error],
      LogPrefix.ExtraGameInfo
    )
    return EMPTY_SCORE
  }
}
