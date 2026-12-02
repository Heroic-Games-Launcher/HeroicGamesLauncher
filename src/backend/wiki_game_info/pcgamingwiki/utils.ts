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
import { logError, logInfo, LogPrefix } from 'backend/logger'
import { GameScoreInfo, PCGamingWikiInfo } from 'common/types'
import { pcgwGet } from './client'

type CargoQueryResponse = {
  cargoquery: Array<{ title?: { pageID?: string } }>
}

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

    const id = await getPageID(title, gogID)

    if (!id) {
      return { status: 'notFound' }
    }

    const wikitext = await getWikiText(id)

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
    logError(
      [`Was not able to get PCGamingWiki data for ${title}`, error],
      LogPrefix.ExtraGameInfo
    )
    return { status: 'failed' }
  }
}

function getReleaseDates(wikitext: string) {
  const releaseDates = []
  const matches = wikitext.matchAll(releaseDateRegEx)
  for (const match of matches) {
    releaseDates.push(`${match[1]}: ${match[2]}`)
  }
  return releaseDates
}

async function getPageID(title: string, id?: string): Promise<string | null> {
  if (id) {
    const { data } = await pcgwGet<CargoQueryResponse>(
      `https://www.pcgamingwiki.com/w/api.php?action=cargoquery&tables=Infobox_game&fields=Infobox_game._pageID%3DpageID%2C&where=Infobox_game.GOGcom_ID%20HOLDS%20${id}&format=json`
    )

    const number = data.cargoquery[0]?.title?.pageID

    if (number) {
      return number
    }
  }

  const { data } = await pcgwGet<SearchResponse>(
    `https://www.pcgamingwiki.com/w/api.php?action=query&list=search&srsearch=${title.replaceAll(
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
      `https://www.pcgamingwiki.com/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url&titles=${encodeURIComponent(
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

async function getWikiText(id: string): Promise<string | null> {
  const { data } = await pcgwGet<ParseResponse>(
    `https://www.pcgamingwiki.com/w/api.php?action=parse&format=json&pageid=${id}&redirects=true&prop=wikitext`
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
