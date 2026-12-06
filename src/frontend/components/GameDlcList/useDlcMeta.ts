import { useEffect, useState } from 'react'
import { Runner } from 'common/types'
import { getGameInfo } from 'frontend/helpers'

export interface DlcMeta {
  imageUrl?: string
  storeUrl?: string
}

async function loadLegendaryMeta(ids: string[]) {
  const entries = await Promise.all(
    ids.map(async (id): Promise<[string, DlcMeta]> => {
      const info = await getGameInfo(id, 'legendary')
      return [
        id,
        {
          imageUrl: info?.art_cover || info?.art_square || undefined,
          storeUrl: info?.store_url || info?.extra?.storeUrl || undefined
        }
      ]
    })
  )
  return Object.fromEntries(entries)
}

// Artwork and store links per DLC
export function useDlcMeta(runner: Runner, ids: string[]) {
  const [meta, setMeta] = useState<Record<string, DlcMeta>>({})
  const key = ids.join('|')

  useEffect(() => {
    if (ids.length === 0) return
    let cancelled = false
    const load = async (): Promise<Record<string, DlcMeta>> => {
      if (runner === 'legendary') return loadLegendaryMeta(ids)
      if (runner === 'gog') return window.api.getGOGDlcMeta(ids)
      return {}
    }
    load()
      .then((result) => {
        if (!cancelled) setMeta(result)
      })
      .catch((error) =>
        window.api.logError(`Failed to load DLC art: ${String(error)}`)
      )
    return () => {
      cancelled = true
    }
    // ids is captured through key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runner, key])

  return meta
}
