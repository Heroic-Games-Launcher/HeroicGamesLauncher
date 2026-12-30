import axios from 'axios'
import { app } from 'electron'
import { logError, LogPrefix } from 'backend/logger'
import type {
  CatalogLocaleSettings,
  CatalogProduct
} from 'common/types/discounts'

interface CatalogResponse {
  pages: number
  productCount: number
  products: CatalogProduct[]
}

const CATALOG_URL = 'https://catalog.gog.com/v1/catalog'
const PAGE_LIMIT = 48
const MAX_PAGES = 30
// Search results are fetched on demand (after the user types), but a broad
// query can still match a lot of the discounted catalog. Cap it so typing a
// common word doesn't turn into another full-catalog crawl.
const MAX_SEARCH_PAGES = 10

const buildUrl = (
  page: number,
  locale: CatalogLocaleSettings,
  hideOwned: boolean,
  query?: string
) => {
  const params = new URLSearchParams({
    limit: String(PAGE_LIMIT),
    order: 'desc:trending',
    discounted: 'eq:true',
    productType: 'in:game,pack,dlc',
    page: String(page),
    countryCode: locale.countryCode,
    locale: locale.locale,
    currencyCode: locale.currencyCode
  })

  if (query) {
    params.append('query', query)
  }

  if (hideOwned) {
    params.append('hideOwned', 'true')
  }

  return `${CATALOG_URL}?${params.toString()}`
}

export const buildGogSearchUrl = (
  query: string,
  page: number,
  locale: CatalogLocaleSettings,
  hideOwned: boolean
) => buildUrl(page, locale, hideOwned, query)

const fetchPage = async (
  page: number,
  locale: CatalogLocaleSettings,
  hideOwned: boolean,
  token: string | undefined,
  query?: string
) => {
  const headers: Record<string, string> = {
    'User-Agent': `HeroicGamesLauncher/${app.getVersion()}`
  }

  if (hideOwned && token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  const { data } = await axios.get<CatalogResponse>(
    buildUrl(page, locale, hideOwned, query),
    {
      timeout: 15000,
      headers
    }
  )
  return data
}

const fetchPages = async (
  first: CatalogResponse,
  totalPages: number,
  locale: CatalogLocaleSettings,
  hideOwned: boolean,
  token: string | undefined,
  query?: string
) => {
  if (totalPages <= 1) return first.products ?? []

  const rest = await Promise.all(
    Array.from({ length: totalPages - 1 }, (_, i) =>
      fetchPage(i + 2, locale, hideOwned, token, query)
        .then((d) => d.products ?? [])
        .catch((err: unknown) => {
          logError(
            `Failed to fetch discounts page ${i + 2}: ${String(err)}`,
            LogPrefix.Backend
          )
          return [] as CatalogProduct[]
        })
    )
  )

  const all = [...(first.products ?? []), ...rest.flat()]
  // GOG's catalog is ordered by dynamic trending, so the same product can
  // appear on multiple pages if ranking shifts mid-fetch. Dedupe by id to
  // avoid duplicate React keys in the grid.
  const seen = new Set<string>()
  return all.filter((p) => {
    if (seen.has(p.id)) return false
    seen.add(p.id)
    return true
  })
}

export const fetchAllDiscounts = async (
  locale: CatalogLocaleSettings,
  hideOwned: boolean,
  token: string | undefined
) => {
  const first = await fetchPage(1, locale, hideOwned, token)
  const totalPages = Math.min(first.pages, MAX_PAGES)
  return fetchPages(first, totalPages, locale, hideOwned, token)
}

export const searchGogDiscounts = async (
  query: string,
  locale: CatalogLocaleSettings,
  hideOwned: boolean,
  token: string | undefined
) => {
  const trimmed = query.trim()
  if (!trimmed) return []

  const first = await fetchPage(1, locale, hideOwned, token, trimmed)
  const totalPages = Math.min(first.pages ?? 0, MAX_SEARCH_PAGES)
  if (totalPages <= 0) return []
  return fetchPages(first, totalPages, locale, hideOwned, token, trimmed)
}
