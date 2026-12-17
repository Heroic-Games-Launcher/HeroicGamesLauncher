import { GameScreenshot } from 'common/types'
import CacheStore from 'backend/cache'
import { logWarning, LogPrefix } from 'backend/logger'
import { getSteamScreenshotsByTitle } from '../storeManagerCommon/steam_storefront'
import { apiUrl } from './constants'
import { extractZoomScreenshots } from './parse_screenshots'
import { ZoomUser } from './user'

const screenshotsCache = new CacheStore<GameScreenshot[]>(
  'zoom_screenshots',
  60 * 24 * 30
)

async function getZoomGallery(appName: string): Promise<GameScreenshot[]> {
  try {
    const game = await ZoomUser.makeRequest<unknown>(
      `${apiUrl}/li/game/${appName}`
    )

    return extractZoomScreenshots(game)
  } catch (error) {
    logWarning(
      [`Unable to read ZOOM screenshots for ${appName}`, error],
      LogPrefix.Zoom
    )
    return []
  }
}

/**
 * Screenshots for a ZOOM Platform game.
 *
 * ZOOM's library API does not document a gallery field, so we try the single
 * game endpoint first and fall back to the Steam storefront (most ZOOM titles
 * are re-releases with a Steam page) when it comes back empty.
 */
export async function getZoomScreenshots(
  appName: string,
  title: string
): Promise<GameScreenshot[]> {
  const cached = screenshotsCache.get(appName)
  if (cached) {
    return cached
  }

  const fromZoom = await getZoomGallery(appName)
  const screenshots =
    fromZoom.length > 0 ? fromZoom : await getSteamScreenshotsByTitle(title)

  if (screenshots.length > 0) {
    screenshotsCache.set(appName, screenshots)
  }

  return screenshots
}
