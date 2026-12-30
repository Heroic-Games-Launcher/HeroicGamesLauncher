import type {
  CatalogLocaleSettings,
  CatalogProduct,
  CatalogRating,
  CatalogTag,
  DiscountStore,
  GogDealsRegion
} from 'common/types/discounts'

const GOG_AFFILIATE_ID = '1838482841'

// Only country and currency vary by language. GOG's catalog API rejects
// most locale values, so we always send en-US — the locale doesn't affect
// the discount listings, only the storeLink language path.
// GOG supports: AUD, BRL, CAD, CHF, CNY, CZK, DKK, EUR, GBP, HUF, NOK, PLN,
// RON, RUB, SEK, TRY, ZAR (in their respective regions) and USD everywhere.
// Unsupported native currencies fall back to USD.
const COUNTRY_CURRENCY_MAP: Record<
  string,
  { countryCode: string; currencyCode: string }
> = {
  en: { countryCode: 'US', currencyCode: 'USD' },
  pt_BR: { countryCode: 'BR', currencyCode: 'BRL' },
  pt: { countryCode: 'PT', currencyCode: 'EUR' },
  de: { countryCode: 'DE', currencyCode: 'EUR' },
  es: { countryCode: 'ES', currencyCode: 'EUR' },
  fr: { countryCode: 'FR', currencyCode: 'EUR' },
  it: { countryCode: 'IT', currencyCode: 'EUR' },
  nl: { countryCode: 'NL', currencyCode: 'EUR' },
  pl: { countryCode: 'PL', currencyCode: 'PLN' },
  ru: { countryCode: 'RU', currencyCode: 'RUB' },
  uk: { countryCode: 'UA', currencyCode: 'USD' },
  ja: { countryCode: 'JP', currencyCode: 'USD' },
  ko: { countryCode: 'KR', currencyCode: 'USD' },
  zh_Hans: { countryCode: 'CN', currencyCode: 'CNY' },
  zh_Hant: { countryCode: 'TW', currencyCode: 'USD' },
  tr: { countryCode: 'TR', currencyCode: 'TRY' },
  cs: { countryCode: 'CZ', currencyCode: 'CZK' },
  hu: { countryCode: 'HU', currencyCode: 'HUF' },
  sv: { countryCode: 'SE', currencyCode: 'SEK' },
  da: { countryCode: 'DK', currencyCode: 'DKK' },
  nb_NO: { countryCode: 'NO', currencyCode: 'NOK' },
  fi: { countryCode: 'FI', currencyCode: 'EUR' },
  el: { countryCode: 'GR', currencyCode: 'EUR' },
  ro: { countryCode: 'RO', currencyCode: 'RON' },
  ar: { countryCode: 'SA', currencyCode: 'USD' },
  he: { countryCode: 'IL', currencyCode: 'USD' }
}

const DEFAULT_COUNTRY_CURRENCY = { countryCode: 'US', currencyCode: 'USD' }

interface RegionOption {
  countryCode: string
  currencyCode: string
  label: string
}

// Deduplicated (countryCode+currencyCode) list for the Store override picker.
// Currencies are restricted to those GOG supports (AUD, BRL, CAD, CHF, CNY,
// CZK, DKK, EUR, GBP, HUF, NOK, PLN, RON, RUB, SEK, TRY, ZAR, USD); regions
// without a supported native currency use USD, which GOG accepts everywhere.
// Translation keys below are referenced via template literals, so list them
// here explicitly for i18next-parser to extract.
// t('discounts.region.countries.AU', 'Australia')
// t('discounts.region.countries.BR', 'Brazil')
// t('discounts.region.countries.CA', 'Canada')
// t('discounts.region.countries.CH', 'Switzerland')
// t('discounts.region.countries.CN', 'China')
// t('discounts.region.countries.CZ', 'Czechia')
// t('discounts.region.countries.DE', 'Germany')
// t('discounts.region.countries.DK', 'Denmark')
// t('discounts.region.countries.ES', 'Spain')
// t('discounts.region.countries.FI', 'Finland')
// t('discounts.region.countries.FR', 'France')
// t('discounts.region.countries.GB', 'United Kingdom')
// t('discounts.region.countries.GR', 'Greece')
// t('discounts.region.countries.HU', 'Hungary')
// t('discounts.region.countries.IL', 'Israel')
// t('discounts.region.countries.IT', 'Italy')
// t('discounts.region.countries.JP', 'Japan')
// t('discounts.region.countries.KR', 'South Korea')
// t('discounts.region.countries.NL', 'Netherlands')
// t('discounts.region.countries.NO', 'Norway')
// t('discounts.region.countries.PL', 'Poland')
// t('discounts.region.countries.PT', 'Portugal')
// t('discounts.region.countries.RO', 'Romania')
// t('discounts.region.countries.RU', 'Russia')
// t('discounts.region.countries.ZA', 'South Africa')
// t('discounts.region.countries.SE', 'Sweden')
// t('discounts.region.countries.TR', 'Turkey')
// t('discounts.region.countries.TW', 'Taiwan')
// t('discounts.region.countries.UA', 'Ukraine')
// t('discounts.region.countries.US', 'United States')
export const REGION_OPTIONS: RegionOption[] = [
  { countryCode: 'US', currencyCode: 'USD', label: 'United States' },
  { countryCode: 'AU', currencyCode: 'AUD', label: 'Australia' },
  { countryCode: 'BR', currencyCode: 'BRL', label: 'Brazil' },
  { countryCode: 'CA', currencyCode: 'CAD', label: 'Canada' },
  { countryCode: 'CN', currencyCode: 'CNY', label: 'China' },
  { countryCode: 'CZ', currencyCode: 'CZK', label: 'Czechia' },
  { countryCode: 'DK', currencyCode: 'DKK', label: 'Denmark' },
  { countryCode: 'FI', currencyCode: 'EUR', label: 'Finland' },
  { countryCode: 'FR', currencyCode: 'EUR', label: 'France' },
  { countryCode: 'DE', currencyCode: 'EUR', label: 'Germany' },
  { countryCode: 'GR', currencyCode: 'EUR', label: 'Greece' },
  { countryCode: 'HU', currencyCode: 'HUF', label: 'Hungary' },
  { countryCode: 'IL', currencyCode: 'USD', label: 'Israel' },
  { countryCode: 'IT', currencyCode: 'EUR', label: 'Italy' },
  { countryCode: 'JP', currencyCode: 'USD', label: 'Japan' },
  { countryCode: 'NL', currencyCode: 'EUR', label: 'Netherlands' },
  { countryCode: 'NO', currencyCode: 'NOK', label: 'Norway' },
  { countryCode: 'PL', currencyCode: 'PLN', label: 'Poland' },
  { countryCode: 'PT', currencyCode: 'EUR', label: 'Portugal' },
  { countryCode: 'RO', currencyCode: 'RON', label: 'Romania' },
  { countryCode: 'RU', currencyCode: 'RUB', label: 'Russia' },
  { countryCode: 'ZA', currencyCode: 'ZAR', label: 'South Africa' },
  { countryCode: 'KR', currencyCode: 'USD', label: 'South Korea' },
  { countryCode: 'ES', currencyCode: 'EUR', label: 'Spain' },
  { countryCode: 'SE', currencyCode: 'SEK', label: 'Sweden' },
  { countryCode: 'CH', currencyCode: 'CHF', label: 'Switzerland' },
  { countryCode: 'TW', currencyCode: 'USD', label: 'Taiwan' },
  { countryCode: 'TR', currencyCode: 'TRY', label: 'Turkey' },
  { countryCode: 'UA', currencyCode: 'USD', label: 'Ukraine' },
  { countryCode: 'GB', currencyCode: 'GBP', label: 'United Kingdom' }
]

// Keep in sync with GMG_CURRENCIES in src/backend/discounts/gmg.ts.
// 'TRL' is GMG's (dated) code for the Turkish lira.
export const GMG_CURRENCIES = [
  'AUD',
  'BRL',
  'CAD',
  'CNY',
  'EUR',
  'GBP',
  'KRW',
  'TRL',
  'USD'
] as const

export const getGmgAutoCurrency = (regionCurrency: string): string =>
  (GMG_CURRENCIES as readonly string[]).includes(regionCurrency)
    ? regionCurrency
    : 'USD'

const GMG_CURRENCY_OVERRIDE_KEY = 'discounts.gmgCurrencyOverride'

export const getStoredGmgCurrency = (): string | null => {
  try {
    const stored = localStorage.getItem(GMG_CURRENCY_OVERRIDE_KEY)
    if (!stored) return null
    return (GMG_CURRENCIES as readonly string[]).includes(stored)
      ? stored
      : null
  } catch {
    return null
  }
}

export const setStoredGmgCurrency = (currency: string | null) => {
  try {
    if (currency) {
      localStorage.setItem(GMG_CURRENCY_OVERRIDE_KEY, currency)
    } else {
      localStorage.removeItem(GMG_CURRENCY_OVERRIDE_KEY)
    }
  } catch {
    // ignore storage errors (private mode, quota, etc.)
  }
}

const LOCALE_OVERRIDE_KEY = 'discounts.regionOverride'

export const getStoredRegionOverride = (): string | null => {
  try {
    const stored = localStorage.getItem(LOCALE_OVERRIDE_KEY)
    if (!stored) return null
    return REGION_OPTIONS.some((r) => r.countryCode === stored) ? stored : null
  } catch {
    return null
  }
}

export const setStoredRegionOverride = (countryCode: string | null) => {
  try {
    if (countryCode) {
      localStorage.setItem(LOCALE_OVERRIDE_KEY, countryCode)
    } else {
      localStorage.removeItem(LOCALE_OVERRIDE_KEY)
    }
  } catch {
    // ignore storage errors (private mode, quota, etc.)
  }
}

export const getLocaleSettings = (
  language: string,
  regionOverride?: string | null,
  gogRegion?: GogDealsRegion | null
): CatalogLocaleSettings => {
  if (regionOverride) {
    const match = REGION_OPTIONS.find((r) => r.countryCode === regionOverride)
    if (match) {
      return {
        countryCode: match.countryCode,
        currencyCode: match.currencyCode,
        locale: 'en-US'
      }
    }
  }

  if (gogRegion) {
    return {
      countryCode: gogRegion.countryCode,
      currencyCode: gogRegion.currencyCode,
      locale: 'en-US'
    }
  }

  const baseLang = language.split(/[-_]/)[0]
  const { countryCode, currencyCode } =
    COUNTRY_CURRENCY_MAP[language] ??
    COUNTRY_CURRENCY_MAP[baseLang] ??
    DEFAULT_COUNTRY_CURRENCY

  return { countryCode, currencyCode, locale: 'en-US' }
}

// GOG's affiliate program requires links to use the af.gog.com domain with
// the path of the original www.gog.com URL preserved, plus the ?as=<id>
// affiliate parameter. Links pointing at www.gog.com directly are not
// tracked by GOG even if ?as= is present.
const withGogAffiliate = (storeLink: string): string => {
  try {
    const url = new URL(storeLink)
    url.hostname = 'af.gog.com'
    url.searchParams.set('as', GOG_AFFILIATE_ID)
    return url.toString()
  } catch {
    return storeLink
  }
}

// Our Humble affiliate deeplink base. Humble's impact catalog links embed the
// real store destination in their `u` param; we re-wrap that destination with
// our own tracking link so clicks are attributed to Heroic.
const HUMBLE_AFFILIATE_LINK = 'https://humblebundleinc.sjv.io/heroic'

const withHumbleAffiliate = (storeLink: string): string => {
  const destination = new URL(storeLink).searchParams.get('u') ?? storeLink
  return `${HUMBLE_AFFILIATE_LINK}?u=${encodeURIComponent(destination)}`
}

// 'deeplink' feeds arrive already tagged with our affiliate code; rewriting
// those links would break attribution. 'rewrite' feeds carry a store URL (or
// an impact link we unwrap) that we tag with our own affiliate link.
type AffiliateStrategy =
  | { kind: 'rewrite'; rewrite: (storeLink: string) => string }
  | { kind: 'deeplink' }

const AFFILIATE_STRATEGIES: Record<DiscountStore, AffiliateStrategy> = {
  gog: { kind: 'rewrite', rewrite: withGogAffiliate },
  gmg: { kind: 'deeplink' },
  humble: { kind: 'rewrite', rewrite: withHumbleAffiliate }
}

export const getAffiliateLink = (
  product: CatalogProduct,
  disableGOGAffiliate = true,
  disableHumbleAffiliate = true
): string => {
  const store = product.store ?? 'gog'
  if (store === 'gog' && disableGOGAffiliate) return product.storeLink
  if (store === 'humble' && disableHumbleAffiliate) return product.storeLink
  const strategy = AFFILIATE_STRATEGIES[store]
  return strategy.kind === 'rewrite'
    ? strategy.rewrite(product.storeLink)
    : product.storeLink
}

// The Deals page only preloads the top trending GOG discounts, so a search
// term can match discounted games that were never in that first batch. Append
// on-demand catalog search results for GOG, keeping existing items first and
// deduping by id. Local title filtering still runs afterwards, so fuzzy
// catalog matches that don't actually contain the query stay hidden.
export const mergeGogSearchResults = (
  products: CatalogProduct[],
  searchResults: CatalogProduct[],
  searchQuery: string
): CatalogProduct[] => {
  const query = searchQuery.trim().toLowerCase()
  if (!query || searchResults.length === 0) return products

  const seen = new Set(products.map((p) => p.id))
  const additions: CatalogProduct[] = []
  for (const product of searchResults) {
    if (seen.has(product.id)) continue
    if (!product.title.toLowerCase().includes(query)) continue
    seen.add(product.id)
    additions.push(product)
  }

  return additions.length > 0 ? [...products, ...additions] : products
}

export const parseDiscountPercent = (discount: string): number => {
  const match = /(\d+)/.exec(discount)
  return match ? parseInt(match[1], 10) : 0
}

export const parsePriceAmount = (amount?: string): number => {
  if (!amount) return 0
  const parsed = parseFloat(amount)
  return Number.isFinite(parsed) ? parsed : 0
}

export type DiscountSort =
  | 'trending'
  | 'discount'
  | 'price-asc'
  | 'price-desc'
  | 'release-asc'
  | 'release-desc'
  | 'rating-asc'
  | 'rating-desc'

export const parseReleaseTimestamp = (releaseDate?: string): number => {
  if (!releaseDate) return NaN
  const t = new Date(releaseDate).getTime()
  return Number.isFinite(t) ? t : NaN
}

export const PAGE_SIZE_OPTIONS = [20, 50, 100] as const
export const DEFAULT_PAGE_SIZE: (typeof PAGE_SIZE_OPTIONS)[number] = 50
export const RATING_SCALE_MAX = 10
export const OS_OPTIONS = ['windows', 'linux', 'osx', 'xbox'] as const
export type OsOption = (typeof OS_OPTIONS)[number]
export const STORE_OPTIONS: readonly DiscountStore[] = ['gog', 'gmg', 'humble']
export type StoreTab = 'all' | DiscountStore

export type ViewMode = 'grid' | 'list'

// Display names for the store tabs. GOG/GMG are acronyms; Humble is not.
export const STORE_LABELS: Record<DiscountStore, string> = {
  gog: 'GOG',
  gmg: 'GMG',
  humble: 'Humble'
}

// GOG's reviewsRating is on a 0-50 scale; we display it as 0-10.
export const normalizeRating = (rating?: number): number => {
  if (!rating || rating <= 0) return 0
  return rating / 5
}

// PEGI is the most granular of the rating systems GOG returns and covers most
// of its catalog. We key the age-rating filter off PEGI for simplicity.
export const PEGI_AGE_OPTIONS = [3, 7, 12, 16, 18] as const
export type PegiAge = (typeof PEGI_AGE_OPTIONS)[number]

export const getPegiAge = (ratings?: CatalogRating[]): number | null => {
  if (!ratings) return null
  const pegi = ratings.find((r) => r.name === 'pegiRating')
  if (!pegi) return null
  const n = parseInt(pegi.ageRating, 10)
  return Number.isFinite(n) ? n : null
}

// filter out sexual/adult content specifically
const EXPLICIT_TAG_SLUGS = new Set([
  'sexual-content',
  'nudity',
  'nsfw',
  'hentai',
  'erotic',
  'sexual-violence'
])

export const isMatureProduct = (
  tags?: CatalogTag[],
  ratings?: CatalogRating[]
): boolean => {
  if (!tags) return false
  const hasExplicitTag = tags.some((tag) => EXPLICIT_TAG_SLUGS.has(tag.slug))
  const isAdultRated = ratings?.some((r) => {
    const n = parseInt(r.ageRating, 10)
    return Number.isFinite(n) && n >= 18
  })
  return hasExplicitTag && !!isAdultRated
}

// Persisted filter state (excluding regionOverride, which has its own key).
// Stored in localStorage so filters survive navigation and page reloads.
interface StoredDiscountFilters {
  sortBy?: DiscountSort
  selectedGenres?: string[]
  selectedFeatures?: string[]
  selectedOS?: OsOption[]
  storeTab?: StoreTab
  viewMode?: ViewMode
  ratingRange?: [number, number]
  maxPegiAge?: PegiAge | null
  searchQuery?: string
  hideDlcs?: boolean
  showMature?: boolean
  hideOwned?: boolean
  wishlistOnly?: boolean
  pageSize?: number
}

const FILTERS_STORAGE_KEY = 'discounts.filters'

export const loadStoredFilters = (): StoredDiscountFilters => {
  try {
    const raw = localStorage.getItem(FILTERS_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (typeof parsed !== 'object' || parsed === null) return {}
    return parsed as StoredDiscountFilters
  } catch {
    return {}
  }
}

export const saveStoredFilters = (filters: StoredDiscountFilters) => {
  try {
    localStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify(filters))
  } catch {
    // ignore (private mode, quota, etc.)
  }
}
