import { useContext, useEffect, useState } from 'react'
import type { TFunction } from 'i18next'
import { Runner } from 'common/types'
import { GogDlcCatalogEntry } from 'common/types/gog'
import type { DLCListItem } from 'frontend/components/UI/DLCList'
import ContextProvider from 'frontend/state/ContextProvider'

// GOG: every DLC, owned or not
export function useGogDlcCatalog(runner: Runner, appName: string) {
  const { connectivity } = useContext(ContextProvider)
  const online = connectivity.status === 'online'
  const [catalog, setCatalog] = useState<GogDlcCatalogEntry[]>([])

  useEffect(() => {
    setCatalog([])
    if (runner !== 'gog' || !online) return
    let cancelled = false
    window.api
      .getGOGDlcCatalog(appName)
      .then((result) => {
        if (!cancelled) setCatalog(result ?? [])
      })
      .catch(() => null)
    return () => {
      cancelled = true
    }
  }, [runner, appName, online])

  return catalog
}

// Unowned DLCs as store-only rows
export function getUnownedDlcItems(
  catalog: GogDlcCatalogEntry[],
  ownedIds: string[],
  t: TFunction
): DLCListItem[] {
  const owned = new Set(ownedIds)
  return catalog
    .filter(({ app_name }) => !owned.has(app_name))
    .map((dlc) => ({
      id: dlc.app_name,
      title: dlc.title,
      imageUrl: dlc.imageUrl || undefined,
      storeUrl: dlc.storeUrl,
      checked: false,
      disabled: true,
      notOwned: true,
      note: t('gamepage:info.dlc.notBought', 'Not owned')
    }))
}
