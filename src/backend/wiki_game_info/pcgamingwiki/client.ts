import { app } from 'electron'
import type { AxiosResponse } from 'axios'
import { axiosClient } from 'backend/utils'

const REPOSITORY_URL =
  'https://github.com/Heroic-Games-Launcher/HeroicGamesLauncher'

export function pcgamingWikiUserAgent(version = app.getVersion()) {
  return `HeroicGamesLauncher/${version} (${REPOSITORY_URL})`
}

export async function pcgwGet<T>(url: string): Promise<AxiosResponse<T>> {
  return axiosClient.get<T>(url, {
    headers: { 'User-Agent': pcgamingWikiUserAgent() }
  })
}
