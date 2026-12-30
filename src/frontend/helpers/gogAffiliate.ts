export const GOG_AFFILIATE_ID = '1838482841'

// GOG's affiliate program requires links to use the af.gog.com domain with
// the path of the original www.gog.com URL preserved, plus the ?as=<id>
// affiliate parameter. Links pointing at www.gog.com directly are not
// tracked by GOG even if ?as= is present.
export const withGogAffiliate = (storeLink: string): string => {
  try {
    const url = new URL(storeLink)
    url.hostname = 'af.gog.com'
    url.searchParams.set('as', GOG_AFFILIATE_ID)
    return url.toString()
  } catch {
    return storeLink
  }
}

// Only www.gog.com store pages
export const isGogStoreLink = (link: string): boolean => {
  try {
    const { hostname } = new URL(link)
    return hostname === 'gog.com' || hostname === 'www.gog.com'
  } catch {
    return false
  }
}
