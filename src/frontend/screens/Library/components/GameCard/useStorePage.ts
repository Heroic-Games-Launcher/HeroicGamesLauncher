import { useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import type { GameInfo } from 'common/types'

/** Resolve a store link on first use. The library's Epic URLs are title-based guesses. */
export function useStorePage(
  game: Pick<GameInfo, 'app_name' | 'runner' | 'extra' | 'store_url'>,
  onUnavailable: () => void
) {
  const { app_name: appName, runner } = game
  const navigate = useNavigate()
  const cachedUrl = useRef<string>()
  const libraryUrl =
    runner === 'legendary' ? undefined : game.extra?.storeUrl || game.store_url
  const show =
    runner !== 'sideload' &&
    (!!libraryUrl || runner === 'legendary' || runner === 'gog')

  async function onLinkClick(signal: AbortSignal, external: boolean) {
    let url = libraryUrl || cachedUrl.current
    try {
      if (!url) url = (await window.api.getExtraInfo(appName, runner))?.storeUrl
      if (signal.aborted) return
      if (!url || !['https:', 'http:'].includes(new URL(url).protocol)) {
        return onUnavailable()
      }
    } catch (error) {
      if (signal.aborted) return
      window.api.logError(
        `Could not load store page for ${runner}/${appName}: ${String(error)}`
      )
      return onUnavailable()
    }

    cachedUrl.current = url
    if (external) window.api.openWebviewPage(url)
    else void navigate(`/store-page?store-url=${encodeURIComponent(url)}`)
  }

  return { show, onLinkClick }
}
