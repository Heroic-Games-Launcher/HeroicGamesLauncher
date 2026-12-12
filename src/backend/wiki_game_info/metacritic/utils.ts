import { GameScoreInfo } from 'common/types'
import { axiosClient } from 'backend/utils'
import CacheStore from 'backend/cache'
import { logWarning, LogPrefix } from 'backend/logger'
import { pickBestTitleMatch } from 'backend/utils/title_match'

const BASE_URL = 'https://backend.metacritic.com'
// mcoTypeId=13 is Metacritic's id for games.
const GAMES_TYPE_ID = 13

type MetacriticSearchItem = {
  title?: string
  slug?: string
  criticScoreSummary?: { score?: number | null }
}

type SearchResponse = { data?: { items?: MetacriticSearchItem[] } }

const EMPTY_SCORE: GameScoreInfo = { score: '', urlid: '' }

// Scores change rarely, so a month of cache is safe and keeps the number of
// requests to a minimum.
const scoreCache = new CacheStore<GameScoreInfo>(
  'metacritic_scores',
  60 * 24 * 30
)
// Games without a Metacritic page would otherwise be looked up on every game
// page open, since there is no score to cache.
const missCache = new CacheStore<true>('metacritic_misses', 60 * 24)

export function parseMetacriticScore(
  items: MetacriticSearchItem[],
  title: string
): GameScoreInfo {
  const candidates = items
    .filter(
      (item): item is MetacriticSearchItem & { title: string } =>
        typeof item.title === 'string'
    )
    .map((item) => ({ ...item, name: item.title }))

  const match = pickBestTitleMatch(candidates, title)
  const score = match?.criticScoreSummary?.score

  if (typeof score !== 'number') {
    return EMPTY_SCORE
  }

  return {
    score: String(score),
    urlid: match?.slug ?? ''
  }
}

/**
 * Metacritic score for a game, read from the JSON API that powers
 * metacritic.com itself.
 *
 * The endpoint is not documented and has no key, so treat it as best effort:
 * it is cached for a month and any failure simply yields an empty score.
 */
export async function getMetacriticScore(
  title: string
): Promise<GameScoreInfo> {
  if (!title.trim()) {
    return EMPTY_SCORE
  }

  const cached = scoreCache.get(title)
  if (cached) {
    return cached
  }

  if (missCache.get(title)) {
    return EMPTY_SCORE
  }

  try {
    const { data } = await axiosClient.get<SearchResponse>(
      `${BASE_URL}/finder/metacritic/search/${encodeURIComponent(title)}/web`,
      { params: { mcoTypeId: GAMES_TYPE_ID } }
    )

    const result = parseMetacriticScore(data?.data?.items ?? [], title)

    if (result.score) {
      scoreCache.set(title, result)
    } else {
      missCache.set(title, true)
    }

    return result
  } catch (error) {
    logWarning(
      [`Unable to read the Metacritic score for ${title}`, error],
      LogPrefix.ExtraGameInfo
    )
    return EMPTY_SCORE
  }
}
