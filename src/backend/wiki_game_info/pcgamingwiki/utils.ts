import {
  coverRegEx,
  direct3DVersionsRegEx,
  genresRegEx,
  howLongToBeatIDRegEx,
  idgbRegEx,
  metacriticRegEx,
  opencriticRegEx,
  releaseDateRegEx,
  steamIDRegEx
} from './constants'
import {
  logDebug,
  logError,
  logInfo,
  logWarning,
  LogPrefix
} from 'backend/logger'
import { GameScoreInfo, PCGamingWikiInfo } from 'common/types'
import { httpStatus, summarizeError } from 'backend/utils/error_summary'
import { pcgwGet } from './client'

const PCGW_BASE_URL = 'https://www.pcgamingwiki.com'
const API_URL = `${PCGW_BASE_URL}/w/api.php`
const GOG_REDIRECT_URL = `${PCGW_BASE_URL}/api/gog.php`

type SearchResponse = {
  query: { search: Array<{ pageid: string; title?: string }> }
}

type ImageInfoResponse = {
  query?: {
    pages?: Record<string, { imageinfo?: Array<{ url?: string }> }>
  }
}

type ParseResponse = {
  parse: { wikitext?: { '*'?: string } }
}

/**
 * A PCGamingWiki page can be addressed either by its numeric id or by its
 * title. The GOG redirect API only gives us the title, while the search API
 * gives us the id.
 */
type PageRef = { pageId: string } | { pageTitle: string }

type PCGamingWikiResult =
  | { status: 'found'; info: PCGamingWikiInfo }
  | { status: 'notFound' }
  | { status: 'failed' }

export async function getInfoFromPCGamingWiki(
  title: string,
  gogID?: string
): Promise<PCGamingWikiInfo | null> {
  const result = await fetchPCGamingWikiInfo(title, gogID)
  return result.status === 'found' ? result.info : null
}

export async function fetchPCGamingWikiInfo(
  title: string,
  gogID?: string
): Promise<PCGamingWikiResult> {
  try {
    // pcgamingwiki does not like "-" and mostly replaces it with ":"
    title = title.replace(' -', ':')

    logInfo(`Getting PCGamingWiki data for ${title}`, LogPrefix.ExtraGameInfo)

    const page = await resolvePage(title, gogID)

    if (!page) {
      return { status: 'notFound' }
    }

    const wikitext = await getWikiText(page)

    if (!wikitext) {
      return { status: 'notFound' }
    }
    const metacritic = getGameScore(wikitext, metacriticRegEx)
    const opencritic = getGameScore(wikitext, opencriticRegEx)
    const igdb = getGameScore(wikitext, idgbRegEx)
    const steamID = wikitext.match(steamIDRegEx)?.[1] ?? ''
    const howLongToBeatID = wikitext.match(howLongToBeatIDRegEx)?.[1] ?? ''
    const direct3DVersions = wikitext.match(direct3DVersionsRegEx)?.[1] ?? ''
    const genres = wikitext.match(genresRegEx)?.[1] ?? ''

    const releaseDates = getReleaseDates(wikitext)

    const coverFile = wikitext.match(coverRegEx)?.[1]?.trim()
    const cover = coverFile ? await getImageUrl(coverFile) : undefined

    return {
      status: 'found',
      info: {
        steamID,
        howLongToBeatID,
        metacritic,
        opencritic,
        igdb,
        direct3DVersions: direct3DVersions.replaceAll(' ', '').split(','),
        genres: genres.replaceAll(' ', '').split(','),
        releaseDate: releaseDates,
        cover
      }
    }
  } catch (error) {
    logPCGamingWikiFailure(title, error)
    return { status: 'failed' }
  }
}

let blockedWarningLogged = false

/**
 * Being blocked or rate limited by PCGamingWiki is an expected condition on
 * some networks and happens for every game, so a full stack trace per lookup
 * only floods the log. Warn once per session and keep the details at debug.
 */
function logPCGamingWikiFailure(title: string, error: unknown) {
  const status = httpStatus(error)

  if (status === 403 || status === 429) {
    if (blockedWarningLogged) {
      logDebug(
        `PCGamingWiki still refusing ${title} (HTTP ${status})`,
        LogPrefix.ExtraGameInfo
      )
      return
    }

    blockedWarningLogged = true
    logWarning(
      `PCGamingWiki is refusing requests (HTTP ${status}); its wiki data and scores will be skipped`,
      LogPrefix.ExtraGameInfo
    )
    return
  }

  logError(
    [
      `Was not able to get PCGamingWiki data for ${title}: ${summarizeError(error)}`,
      error
    ],
    LogPrefix.ExtraGameInfo
  )
}

function getReleaseDates(wikitext: string) {
  const releaseDates = []
  const matches = wikitext.matchAll(releaseDateRegEx)
  for (const match of matches) {
    releaseDates.push(`${match[1]}: ${match[2]}`)
  }
  return releaseDates
}

async function resolvePage(
  title: string,
  gogId?: string
): Promise<PageRef | null> {
  if (gogId) {
    const pageTitle = await getPageTitleFromGogId(gogId)
    if (pageTitle) {
      return { pageTitle }
    }
  }

  const pageId = await searchPageId(title)
  return pageId ? { pageId } : null
}

/**
 * Resolves a GOG product id to a wiki page using PCGamingWiki's redirect API.
 *
 * This replaces the old `cargoquery` lookup: since the August 2026 server
 * migration the Cargo endpoint requires an authenticated bot password (and the
 * `Infobox_game` table was renamed to `Game`), so it is not usable by an
 * unauthenticated launcher anymore.
 */
async function getPageTitleFromGogId(gogId: string): Promise<string | null> {
  try {
    const { headers } = await pcgwGet<unknown>(
      `${GOG_REDIRECT_URL}?page=${encodeURIComponent(gogId)}`,
      { maxRedirects: 0, validateStatus: () => true }
    )

    return pageTitleFromLocation(headers?.location)
  } catch {
    return null
  }
}

function pageTitleFromLocation(location: unknown): string | null {
  if (typeof location !== 'string') return null

  const match = /\/wiki\/([^?#]+)/.exec(location)
  if (!match) return null

  try {
    return decodeURIComponent(match[1]).replaceAll('_', ' ')
  } catch {
    return null
  }
}

async function searchPageId(title: string): Promise<string | null> {
  const { data } = await pcgwGet<SearchResponse>(
    `${API_URL}?action=query&list=search&srsearch=${title.replaceAll(
      ' ',
      '%20'
    )}&format=json`
  )

  const results: Array<{ pageid: string; title?: string }> = data.query.search
  const exactMatch = results.find(
    (result) => result.title?.toLowerCase() === title.toLowerCase()
  )

  return (exactMatch ?? results[0])?.pageid
}

async function getImageUrl(fileName: string): Promise<string | undefined> {
  try {
    const { data } = await pcgwGet<ImageInfoResponse>(
      `${API_URL}?action=query&format=json&prop=imageinfo&iiprop=url&titles=${encodeURIComponent(
        `File:${fileName}`
      )}`
    )
    const pages = data?.query?.pages
    if (!pages) return undefined
    const page = pages[Object.keys(pages)[0]]
    return page?.imageinfo?.[0]?.url ?? undefined
  } catch {
    return undefined
  }
}

async function getWikiText(page: PageRef): Promise<string | null> {
  const pageParam =
    'pageId' in page
      ? `pageid=${page.pageId}`
      : `page=${encodeURIComponent(page.pageTitle)}`

  const { data } = await pcgwGet<ParseResponse>(
    `${API_URL}?action=parse&format=json&${pageParam}&redirects=true&prop=wikitext`
  )

  if (!data.parse.wikitext || !data.parse.wikitext['*']) {
    return null
  }

  return data.parse.wikitext['*']
}

function getGameScore(text: string, regex: RegExp): GameScoreInfo {
  const regexMatch = text.match(regex)

  return {
    score: regexMatch?.[2] ?? '',
    urlid: regexMatch?.[1] ?? ''
  }
}
