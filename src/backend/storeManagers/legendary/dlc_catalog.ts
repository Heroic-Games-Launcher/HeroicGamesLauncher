import type { DlcCatalogEntry } from 'common/types'
import { axiosClient } from 'backend/utils'
import { logWarning, LogPrefix } from 'backend/logger'

interface EpicOffer {
  id: string
  title: string
  offerType: string
  urlSlug?: string | null
  keyImages?: Array<{ type: string; url: string }>
  offerMappings?: Array<{ pageSlug: string; pageType: string }> | null
}

// Store offers that are real add-ons
const DLC_OFFER_TYPES = new Set(['DLC', 'ADD_ON', 'OTHERS'])
const IMAGE_TYPES = [
  'OfferImageWide',
  'DieselStoreFrontWide',
  'featuredMedia',
  'Thumbnail',
  'OfferImageTall'
]

// CDN-resized copy, full art is MBs
function thumbnailUrl(url: string): string {
  try {
    const thumb = new URL(url)
    thumb.searchParams.set('resize', '1')
    thumb.searchParams.set('w', '360')
    return thumb.toString()
  } catch {
    return url
  }
}

// Store offers to catalog entries
export function offersToCatalog(offers: EpicOffer[]): DlcCatalogEntry[] {
  return offers
    .filter((offer) => DLC_OFFER_TYPES.has(offer.offerType))
    .map((offer) => {
      const images = offer.keyImages ?? []
      const image = IMAGE_TYPES.map((type) =>
        images.find((img) => img.type === type)
      ).find(Boolean)
      const slug =
        offer.offerMappings?.find(({ pageType }) => pageType === 'offer')
          ?.pageSlug ??
        offer.offerMappings?.[0]?.pageSlug ??
        offer.urlSlug
      return {
        app_name: offer.id,
        title: offer.title,
        imageUrl: image ? thumbnailUrl(image.url) : undefined,
        imageFallbackUrl: image?.url,
        storeUrl: slug ? `https://store.epicgames.com/p/${slug}` : undefined
      }
    })
}

// Every add-on sold for a namespace
export async function fetchEpicDlcCatalog(
  namespace: string
): Promise<DlcCatalogEntry[]> {
  const query = `query ($namespace: String!) {
    Catalog {
      catalogOffers(
        namespace: $namespace
        params: { category: "addons|digitalextras", count: 1000 }
      ) {
        elements {
          id
          title
          offerType
          urlSlug
          keyImages { type url }
          offerMappings { pageSlug pageType }
        }
      }
    }
  }`
  try {
    const { data } = await axiosClient.post<{
      data?: { Catalog?: { catalogOffers?: { elements?: EpicOffer[] } } }
    }>(
      'https://launcher.store.epicgames.com/graphql',
      { query, variables: { namespace } },
      {
        headers: {
          'Content-Type': 'application/json',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) EpicGamesLauncher'
        }
      }
    )
    return offersToCatalog(data.data?.Catalog?.catalogOffers?.elements ?? [])
  } catch (error) {
    logWarning(
      `Could not load Epic DLC catalog: ${String(error)}`,
      LogPrefix.Legendary
    )
    return []
  }
}
