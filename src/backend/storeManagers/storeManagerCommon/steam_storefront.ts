import { GameScreenshot } from 'common/types'
import { axiosClient } from 'backend/utils'
import CacheStore from 'backend/cache'
import { logWarning, LogPrefix } from 'backend/logger'
import { getSteamScreenshots } from './screenshots'
import { pickBestTitleMatch } from 'backend/utils/title_match'

const STORE_SEARCH_URL = 'https://store.steampowered.com/api/storesearch/'
const APP_DETAILS_URL = 'https://store.steampowered.com/api/appdetails'

type StoreSearchResponse = {
  items?: Array<{ id?: number; name?: string }>
}

type AppDetailsResponse = Record<
  string,
  { success?: boolean; data?: { screenshots?: unknown } }
>

// The store cache is keyed by title and lives for a month: a title and its
// Steam page do not change often, and this keeps us far below the ~200
// requests / 5 minutes the public storefront tolerates.
const screenshotsCache = new CacheStore<GameScreenshot[]>(
  'steam_storefront_screenshots',
  60 * 24 * 30
)

export async function findSteamAppId(
  title: string
): Promise<number | undefined> {
  try {
    const { data } = await axiosClient.get<StoreSearchResponse>(
      STORE_SEARCH_URL,
      { params: { term: title, cc: 'us', l: 'english' } }
    )

    const candidates = (data.items ?? [])
      .filter(
        (item): item is { id: number; name: string } =>
          typeof item.id === 'number' && typeof item.name === 'string'
      )
      .map((item) => ({ id: item.id, name: item.name }))

    return pickBestTitleMatch(candidates, title)?.id
  } catch (error) {
    logWarning(
      [`Unable to search the Steam store for ${title}`, error],
      LogPrefix.ExtraGameInfo
    )
    return undefined
  }
}

export async function getSteamStoreScreenshots(
  appId: number
): Promise<GameScreenshot[]> {
  try {
    const { data } = await axiosClient.get<AppDetailsResponse>(
      APP_DETAILS_URL,
      { params: { appids: appId, filters: 'screenshots' } }
    )

    return getSteamScreenshots(data?.[appId]?.data?.screenshots)
  } catch (error) {
    logWarning(
      [`Unable to read Steam store screenshots for ${appId}`, error],
      LogPrefix.ExtraGameInfo
    )
    return []
  }
}

/**
 * Resolves screenshots for any title through the public Steam storefront.
 * Used by stores that do not expose a gallery (ZOOM, sideloaded games).
 */
export async function getSteamScreenshotsByTitle(
  title: string
): Promise<GameScreenshot[]> {
  if (!title.trim()) {
    return []
  }

  const cached = screenshotsCache.get(title)
  if (cached) {
    return cached
  }

  const appId = await findSteamAppId(title)
  const screenshots = appId ? await getSteamStoreScreenshots(appId) : []

  if (screenshots.length > 0) {
    screenshotsCache.set(title, screenshots)
  }

  return screenshots
}
