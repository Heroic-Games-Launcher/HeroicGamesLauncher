import {
  crossoverLinkIDRegEx,
  crossoverRatingRegEx,
  wineRatingRegEx
} from './constants'
import {
  logDebug,
  logError,
  logInfo,
  logWarning,
  LogPrefix
} from 'backend/logger'
import { AppleGamingWikiInfo } from 'common/types'
import { httpStatus, summarizeError } from 'backend/utils/error_summary'
import { agwGet } from 'backend/wiki_game_info/pcgamingwiki/client'

type AppleGamingWikiSearchResponse = {
  query: { search: Array<{ pageid: string }> }
}

type AppleGamingWikiParseResponse = {
  parse: { wikitext?: { '*'?: string } }
}

const APPLE_GAMING_WIKI_API = 'https://www.applegamingwiki.com/w/api.php'

export async function getInfoFromAppleGamingWiki(
  title: string
): Promise<AppleGamingWikiInfo | null> {
  try {
    // applegamingwiki does not like "-" and mostly replaces it with ":"
    title = title.replace(' -', ':')

    logInfo(
      `Getting AppleGamingWiki data for ${title}`,
      LogPrefix.ExtraGameInfo
    )

    const id = await getPageID(title)

    if (!id) {
      return null
    }

    const wikitext = await getWikiText(id)

    return {
      crossoverRating: wikitext?.match(crossoverRatingRegEx)?.[1] ?? '',
      wineRating: wikitext?.match(wineRatingRegEx)?.[1] ?? '',
      crossoverLink: wikitext?.match(crossoverLinkIDRegEx)?.[1] ?? ''
    }
  } catch (error) {
    logAppleGamingWikiFailure(title, error)
    return null
  }
}

let blockedWarningLogged = false

function logAppleGamingWikiFailure(title: string, error: unknown) {
  const status = httpStatus(error)

  if (status === 403 || status === 429) {
    if (blockedWarningLogged) {
      logDebug(
        `AppleGamingWiki still refusing ${title} (HTTP ${status})`,
        LogPrefix.ExtraGameInfo
      )
      return
    }

    blockedWarningLogged = true
    logWarning(
      `AppleGamingWiki is refusing requests (HTTP ${status}); its compatibility data will be skipped`,
      LogPrefix.ExtraGameInfo
    )
    return
  }

  logError(
    [
      `Was not able to get AppleGamingWiki data for ${title}: ${summarizeError(error)}`,
      error
    ],
    LogPrefix.ExtraGameInfo
  )
}

async function getPageID(title: string): Promise<string> {
  const { data } = await agwGet<AppleGamingWikiSearchResponse>(
    `${APPLE_GAMING_WIKI_API}?action=query&list=search&srsearch=${title.replaceAll(
      ' ',
      '%20'
    )}&format=json`
  )

  return data.query.search[0]?.pageid
}

async function getWikiText(id: string): Promise<string | null> {
  const { data } = await agwGet<AppleGamingWikiParseResponse>(
    `${APPLE_GAMING_WIKI_API}?action=parse&format=json&pageid=${id}&redirects=true&prop=wikitext`
  )

  if (!data.parse.wikitext || !data.parse.wikitext['*']) {
    return null
  }

  return data.parse.wikitext['*']
}
