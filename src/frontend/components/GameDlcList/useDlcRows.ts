import { useEffect, useState } from 'react'
import { GameInfo, InstallPlatform, Runner } from 'common/types'
import { DLCInfo as GOGDLCInfo } from 'common/types/gog'
import { DLCInfo as LegendaryDLCInfo } from 'common/types/legendary'
import { SteamInstallDlcInfo } from 'common/types/steam'
import type { DLCListItem } from 'frontend/components/UI/DLCList'
import { getGameInfo, getInstallInfo } from 'frontend/helpers'

export type StoreDlc = GOGDLCInfo | LegendaryDLCInfo | SteamInstallDlcInfo

export interface DlcDetails {
  imageUrl?: string
  storeUrl?: string
  size?: number
  // Epic only, used for installs
  info?: GameInfo | null
}

export type DlcRow = Omit<DLCListItem, 'checked'>

interface Options {
  platform?: InstallPlatform
  language?: string
}

async function loadLegendary(ids: string[], platform: InstallPlatform) {
  const entries = await Promise.all(
    ids.map(async (id): Promise<[string, DlcDetails]> => {
      const [info, installInfo] = await Promise.all([
        getGameInfo(id, 'legendary'),
        getInstallInfo(id, 'legendary', platform)
      ])
      return [
        id,
        {
          info: info ?? null,
          imageUrl: info?.art_cover || info?.art_square || undefined,
          storeUrl: info?.store_url || info?.extra?.storeUrl || undefined,
          size: installInfo?.manifest?.download_size
        }
      ]
    })
  )
  return Object.fromEntries(entries)
}

async function loadDetails(
  runner: Runner,
  ids: string[],
  platform: InstallPlatform
): Promise<Record<string, DlcDetails>> {
  if (runner === 'legendary') return loadLegendary(ids, platform)
  if (runner === 'gog') return window.api.getGOGDlcMeta(ids)
  return {}
}

// GOG: universal plus language depot
function gogSize(dlc: GOGDLCInfo, language?: string) {
  const universal = dlc.perLangSize['*']?.download_size ?? 0
  const localized = language
    ? (dlc.perLangSize[language]?.download_size ?? 0)
    : 0
  return universal + localized
}

// Shared row data for every DLC list
export function useDlcRows(
  runner: Runner,
  dlcs: StoreDlc[],
  { platform = 'Windows', language }: Options = {}
) {
  const [details, setDetails] = useState<Record<string, DlcDetails>>({})
  const [loaded, setLoaded] = useState(false)
  const ids = dlcs.map(({ app_name }) => app_name)
  const key = ids.join('|')

  useEffect(() => {
    setLoaded(false)
    if (ids.length === 0) return
    let cancelled = false
    loadDetails(runner, ids, platform)
      .then((result) => {
        if (cancelled) return
        setDetails(result ?? {})
        setLoaded(true)
      })
      .catch((error) => {
        window.api.logError(`Failed to load DLC details: ${String(error)}`)
        if (!cancelled) setLoaded(true)
      })
    return () => {
      cancelled = true
    }
    // ids is captured through key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runner, key, platform])

  const rows: DlcRow[] = dlcs.map((dlc) => {
    const entry = details[dlc.app_name]
    const hasGogSize = 'perLangSize' in dlc && Boolean(dlc.perLangSize)
    // Steam sizes come with the list
    const steamSize = 'download_size' in dlc ? dlc.download_size : undefined
    const knownSize = hasGogSize || runner === 'steam'
    return {
      id: dlc.app_name,
      title: dlc.title,
      imageUrl: entry?.imageUrl || undefined,
      storeUrl: entry?.storeUrl,
      size: hasGogSize
        ? gogSize(dlc as GOGDLCInfo, language)
        : (steamSize ?? entry?.size),
      sizeLoading: !knownSize && !loaded
    }
  })

  return { rows, details, loaded }
}
