import { GameScoreInfo, GameScores } from 'common/types'
import { getMetacriticScore } from './metacritic/utils'
import { getOpenCriticScore } from './opencritic/utils'
import { withTimeout } from 'backend/utils/with_timeout'

const EMPTY_SCORE: GameScoreInfo = { score: '', urlid: '' }
// One slow provider must not hold back the other one (nor the game page).
const PROVIDER_TIMEOUT_MS = 8000

/**
 * Critic scores for a game, resolved outside PCGamingWiki.
 *
 * Each provider caches its own result, so opening the same game page again is
 * free. Scores are deliberately not stored together with the wiki info: that
 * cache lives for 30 days and would freeze an empty result from before the
 * providers had a chance to run.
 */
export async function getGameScores(title: string): Promise<GameScores> {
  const [metacritic, opencritic] = await Promise.all([
    withTimeout(getMetacriticScore(title), PROVIDER_TIMEOUT_MS, EMPTY_SCORE),
    withTimeout(getOpenCriticScore(title), PROVIDER_TIMEOUT_MS, EMPTY_SCORE)
  ])

  return {
    ...(metacritic.score ? { metacritic } : {}),
    ...(opencritic.score ? { opencritic } : {})
  }
}
