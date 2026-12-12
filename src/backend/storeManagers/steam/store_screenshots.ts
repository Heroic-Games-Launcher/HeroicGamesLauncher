import type { GameScreenshot } from 'common/types'
import { logWarning, LogPrefix } from 'backend/logger'
import { axiosClient } from 'backend/utils'
import { getSteamScreenshots } from '../storeManagerCommon/screenshots'

const STEAM_APP_ID = /^\d+$/

type AppDetailsResponse = Record<
  string,
  { data?: { screenshots?: unknown } } | undefined
>

export async function fetchSteamScreenshots(
  appId: string
): Promise<GameScreenshot[]> {
  if (!STEAM_APP_ID.test(appId)) return []

  try {
    const { data } = await axiosClient.get<AppDetailsResponse | null>(
      'https://store.steampowered.com/api/appdetails',
      { params: { appids: appId, filters: 'screenshots' } }
    )
    return getSteamScreenshots(data?.[appId]?.data?.screenshots)
  } catch (error) {
    logWarning(
      ['Unable to get Steam screenshots for', appId, error],
      LogPrefix.Steam
    )
    return []
  }
}
