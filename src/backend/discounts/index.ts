import axios from 'axios'
import { app } from 'electron'
import { addHandler } from 'backend/ipc'
import { logError, logInfo, LogPrefix, logWarning } from 'backend/logger'
import { GOGUser } from 'backend/storeManagers/gog/user'
import type {
  CatalogLocaleSettings,
  GogDealsRegion
} from 'common/types/discounts'
import './gmg'
import './humble'
import { fetchAllDiscounts, searchGogDiscounts } from './gogCatalog'

const WISHLIST_URL = 'https://embed.gog.com/user/wishlist.json'

const FALLBACK_LOCALE: CatalogLocaleSettings = {
  countryCode: 'US',
  locale: 'en-US',
  currencyCode: 'USD'
}

const isFallbackLocale = (locale: CatalogLocaleSettings) =>
  locale.countryCode === FALLBACK_LOCALE.countryCode &&
  locale.currencyCode === FALLBACK_LOCALE.currencyCode &&
  locale.locale === FALLBACK_LOCALE.locale

const USER_DATA_URL = 'https://embed.gog.com/userData.json'

interface GogUserDataResponse {
  country?: string
  selectedCurrency?: { code?: string }
}

const fetchUserDataRegion = async (
  token?: string
): Promise<GogDealsRegion | null> => {
  const headers: Record<string, string> = {
    'User-Agent': `HeroicGamesLauncher/${app.getVersion()}`
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  const { data } = await axios.get<GogUserDataResponse>(USER_DATA_URL, {
    timeout: 10000,
    headers
  })

  const countryCode = data?.country
  const currencyCode = data?.selectedCurrency?.code
  if (typeof countryCode !== 'string' || typeof currencyCode !== 'string') {
    return null
  }
  return {
    countryCode: countryCode.toUpperCase(),
    currencyCode: currencyCode.toUpperCase()
  }
}

addHandler('getGogDealsRegion', async (): Promise<GogDealsRegion | null> => {
  let token: string | undefined = undefined
  if (GOGUser.isLoggedIn()) {
    const credentials = await GOGUser.getCredentials().catch(() => undefined)
    token = credentials?.access_token
  }

  try {
    return await fetchUserDataRegion(token)
  } catch (err) {
    if (token) {
      try {
        return await fetchUserDataRegion()
      } catch {
        // ignore, fall back to the warning below
      }
    }
    logWarning(
      `Failed to fetch GOG region info: ${String(err)}`,
      LogPrefix.Backend
    )
    return null
  }
})

const resolveHideOwnedAuth = async (hideOwned: boolean) => {
  let token: string | undefined = undefined

  if (hideOwned) {
    const credentials = await GOGUser.getCredentials()
    if (credentials) {
      token = credentials.access_token
    } else {
      hideOwned = false
      logWarning(
        'Failed to get user credentials: User maybe is not looged in',
        LogPrefix.Backend
      )
    }
  }

  return { hideOwned, token }
}

addHandler('getGogDiscounts', async (_event, locale, hideOwned = false) => {
  try {
    const auth = await resolveHideOwnedAuth(hideOwned)
    const products = await fetchAllDiscounts(locale, auth.hideOwned, auth.token)
    if (products.length > 0 || isFallbackLocale(locale)) {
      return products
    }

    logInfo(
      `No discounts for ${locale.countryCode}/${locale.currencyCode}, retrying with US/USD`,
      LogPrefix.Backend
    )
    return await fetchAllDiscounts(FALLBACK_LOCALE, auth.hideOwned, auth.token)
  } catch (err) {
    logError(`Failed to fetch GOG discounts: ${String(err)}`, LogPrefix.Backend)
    throw err
  }
})

addHandler(
  'searchGogDiscounts',
  async (_event, query, locale, hideOwned = false) => {
    if (!query.trim()) return []

    try {
      const auth = await resolveHideOwnedAuth(hideOwned)
      return await searchGogDiscounts(query, locale, auth.hideOwned, auth.token)
    } catch (err) {
      logError(
        `Failed to search GOG discounts: ${String(err)}`,
        LogPrefix.Backend
      )
      throw err
    }
  }
)

addHandler('getGogWishlist', async (): Promise<string[]> => {
  const credentials = await GOGUser.getCredentials()
  if (!credentials) return []
  try {
    const { data } = await axios.get<{ wishlist?: Record<string, number> }>(
      WISHLIST_URL,
      {
        timeout: 15000,
        headers: {
          Authorization: `Bearer ${credentials.access_token}`,
          'User-Agent': `HeroicGamesLauncher/${app.getVersion()}`
        }
      }
    )
    return Object.keys(data.wishlist ?? {})
  } catch (err) {
    logError(`Failed to fetch GOG wishlist: ${String(err)}`, LogPrefix.Backend)
    return []
  }
})
