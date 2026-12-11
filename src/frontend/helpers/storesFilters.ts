import type { Runner } from 'common/types'
import type { StoresFilters } from 'frontend/types'

export const defaultStoresFilters: StoresFilters = {
  legendary: true,
  gog: true,
  nile: true,
  sideload: true,
  zoom: true,
  itchio: true,
  steam: true,
  'humble-bundle': true
}

export function normalizeStoresFilters(
  stored: Partial<StoresFilters> | null | undefined
): StoresFilters {
  return { ...defaultStoresFilters, ...stored }
}

export function withStoreEnabled(
  stored: Partial<StoresFilters> | null | undefined,
  runner: Runner
): StoresFilters {
  return { ...normalizeStoresFilters(stored), [runner]: true }
}
