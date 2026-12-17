import { GameScreenshot } from 'common/types'
import { axiosClient } from 'backend/utils'
import CacheStore from 'backend/cache'
import { logWarning, LogPrefix } from 'backend/logger'
import { extractItchioScreenshots } from './parse_screenshots'

// itch.io has no public endpoint that exposes a game's gallery, so we read the
// screenshots from the game page itself. Pages are cached for a month because
// the gallery only changes when the developer uploads new images.
const screenshotsCache = new CacheStore<GameScreenshot[]>(
  'itchio_screenshots',
  60 * 24 * 30
)

export async function getItchioScreenshots(
  storeUrl?: string
): Promise<GameScreenshot[]> {
  if (!storeUrl) {
    return []
  }

  const cached = screenshotsCache.get(storeUrl)
  if (cached) {
    return cached
  }

  try {
    const { data } = await axiosClient.get<string>(storeUrl, {
      responseType: 'text',
      headers: { Accept: 'text/html' }
    })

    const screenshots =
      typeof data === 'string' ? extractItchioScreenshots(data) : []

    screenshotsCache.set(storeUrl, screenshots)
    return screenshots
  } catch (error) {
    // Not cached on purpose: a transient failure should be retried next time
    // the game page is opened.
    logWarning(
      [`Unable to read itch.io screenshots from ${storeUrl}`, error],
      LogPrefix.Itchio
    )
    return []
  }
}
