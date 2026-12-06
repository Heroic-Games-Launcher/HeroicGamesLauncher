import { useContext, useEffect, useState } from 'react'
import type { TFunction } from 'i18next'
import { DlcCatalogEntry, Runner } from 'common/types'
import type { DLCListItem } from 'frontend/components/UI/DLCList'
import ContextProvider from 'frontend/state/ContextProvider'

const CATALOG_RUNNERS: Runner[] = ['gog', 'legendary', 'steam']

// Every DLC in the store
export function useDlcCatalog(runner: Runner, appName: string, enabled = true) {
  const { connectivity } = useContext(ContextProvider)
  const online = connectivity.status === 'online'
  const [catalog, setCatalog] = useState<DlcCatalogEntry[]>([])

  useEffect(() => {
    setCatalog([])
    if (!enabled || !CATALOG_RUNNERS.includes(runner) || !online) return
    let cancelled = false
    window.api
      .getDlcCatalog(runner, appName)
      .then((result) => {
        if (!cancelled) setCatalog(result ?? [])
      })
      .catch(() => null)
    return () => {
      cancelled = true
    }
  }, [runner, appName, online, enabled])

  return catalog
}

// Letters and digits only
const normalize = (title: string) =>
  title.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

// Same id, or offer title ends with ours
function matches(entry: DlcCatalogEntry, item: DLCListItem) {
  if (entry.app_name === item.id) return true
  const offer = normalize(entry.title)
  const owned = normalize(item.title)
  if (!offer || !owned) return false
  if (offer === owned) return true
  return owned.length >= 4 && offer.endsWith(owned)
}

// Owned rows get art, unowned rows follow
export function mergeDlcCatalog(
  items: DLCListItem[],
  catalog: DlcCatalogEntry[],
  t: TFunction
): DLCListItem[] {
  const used = new Set<DlcCatalogEntry>()
  const owned = items.map((item) => {
    const entry = catalog.find((e) => !used.has(e) && matches(e, item))
    if (!entry) return item
    used.add(entry)
    return {
      ...item,
      // Store data wins: real links
      imageUrl: entry.imageUrl || item.imageUrl,
      imageFallbackUrl: entry.imageFallbackUrl || item.imageFallbackUrl,
      storeUrl: entry.storeUrl || item.storeUrl
    }
  })
  const unowned: DLCListItem[] = catalog
    .filter((entry) => !used.has(entry))
    .map((entry) => ({
      id: entry.app_name,
      title: entry.title,
      imageUrl: entry.imageUrl,
      imageFallbackUrl: entry.imageFallbackUrl,
      storeUrl: entry.storeUrl,
      checked: false,
      disabled: true,
      notOwned: true,
      note: t('gamepage:info.dlc.notBought', 'Not owned')
    }))
  return [...owned, ...unowned]
}
