import { getInfoFromGamesDB } from 'backend/wiki_game_info/gamesdb/utils'
import { getInfoFromProtonDB } from 'backend/wiki_game_info/protondb/utils'
import { getSteamDeckComp } from 'backend/wiki_game_info/steamdeck/utils'
import { wikiGameInfoStore } from './electronStore'
import { removeSpecialcharacters } from '../utils'
import { PCGamingWikiInfo, SteamInfo, WikiInfo } from 'common/types'
import { logError, logInfo, LogPrefix } from 'backend/logger'
import { getInfoFromAppleGamingWiki } from './applegamingwiki/utils'
import { getHowLongToBeat } from './howlongtobeat/utils'
import { fetchPCGamingWikiInfo } from './pcgamingwiki/utils'
import { getUmuId } from './umu/utils'
import { getGameScores } from './scores'
import { isLinux, isMac } from 'backend/constants/environment'
import type { Game } from 'common/types/game_manager'

async function getSteamWikiInfo(
  title: string,
  appName: string,
  game: Game
): Promise<{ info: WikiInfo; cacheable: boolean }> {
  const pcgwResult = await fetchPCGamingWikiInfo(title)
  const pcgw = pcgwResult.status === 'found' ? pcgwResult.info : null

  const pcgamingwiki: PCGamingWikiInfo = {
    steamID: pcgw?.steamID || appName,
    howLongToBeatID: pcgw?.howLongToBeatID || '',
    metacritic: pcgw?.metacritic ?? { score: '', urlid: '' },
    opencritic: pcgw?.opencritic ?? { score: '', urlid: '' },
    igdb: pcgw?.igdb ?? { score: '', urlid: '' },
    direct3DVersions: pcgw?.direct3DVersions ?? [],
    genres: pcgw?.genres ?? [],
    releaseDate: pcgw?.releaseDate ?? [],
    cover: pcgw?.cover || undefined
  }

  const howlongtobeat = await getHowLongToBeat(
    game,
    pcgamingwiki.howLongToBeatID || undefined
  )

  return {
    info: {
      pcgamingwiki,
      applegamingwiki: null,
      howlongtobeat,
      gamesdb: null,
      steamInfo: null,
      umuId: null
    },
    cacheable: pcgwResult.status !== 'failed'
  }
}

export async function getWikiGameInfo(game: Game): Promise<WikiInfo | null> {
  const gameInfo = game.getGameInfo()
  const appName = gameInfo.app_name
  const runner = gameInfo.runner

  try {
    const title = removeSpecialcharacters(gameInfo.title)
    // Scores have their own providers and cache, so start them right away and
    // only await them at the end. Otherwise a slow Metacritic lookup delays the
    // whole wiki info (HowLongToBeat, compatibility, genres, ...).
    const scoresPromise = getGameScores(title)

    // Steam titles can collide across apps
    const cacheKey = runner === 'steam' ? `steam:${appName}` : title

    // check if we have a cached response
    const cachedResponse = wikiGameInfoStore.get(cacheKey)
    if (cachedResponse) {
      logInfo(
        [`Using cached ExtraGameInfo data for ${title}`],
        LogPrefix.ExtraGameInfo
      )
      // Scores are resolved on every read: they have their own cache and must
      // not be frozen by the 30 day wiki cache.
      return { ...cachedResponse, scores: await scoresPromise }
    }

    logInfo(`Getting ExtraGameInfo data for ${title}`, LogPrefix.ExtraGameInfo)

    if (runner === 'steam') {
      const { info, cacheable } = await getSteamWikiInfo(title, appName, game)
      if (cacheable) {
        wikiGameInfoStore.set(cacheKey, info)
      }
      return { ...info, scores: await scoresPromise }
    }

    const [pcgwResult, gamesdb, applegamingwiki, umuId] = await Promise.all([
      fetchPCGamingWikiInfo(title, runner === 'gog' ? appName : undefined),
      getInfoFromGamesDB(title, appName, runner),
      isMac ? getInfoFromAppleGamingWiki(title) : null,
      isLinux ? getUmuId(appName, runner) : null
    ])
    const pcgamingwiki = pcgwResult.status === 'found' ? pcgwResult.info : null

    // Get HowLongToBeat data, using gog.com site for GOG games, and HLTB ID from PCGamingWiki if available
    const howlongtobeat = await getHowLongToBeat(
      game,
      pcgamingwiki?.howLongToBeatID
    )

    let steamInfo = null
    if (isLinux) {
      // gamesdb is more accurate since we always query by appName
      // pcgamingwiki is queried by title in most cases
      const steamID = gamesdb?.steamID || pcgamingwiki?.steamID
      const [protondb, steamdeck] = await Promise.all([
        getInfoFromProtonDB(steamID),
        getSteamDeckComp(steamID)
      ])

      if (protondb || steamdeck) {
        steamInfo = {
          compatibilityLevel: protondb?.level,
          steamDeckCatagory: steamdeck?.category
        } as SteamInfo
      }
    }

    const wikiGameInfo = {
      pcgamingwiki,
      applegamingwiki,
      howlongtobeat,
      gamesdb,
      steamInfo,
      umuId
    }

    if (pcgwResult.status !== 'failed') {
      wikiGameInfoStore.set(cacheKey, wikiGameInfo)
    }

    return { ...wikiGameInfo, scores: await scoresPromise }
  } catch (error) {
    logError(
      [`Was not able to get ExtraGameInfo data for ${gameInfo.title}`, error],
      LogPrefix.ExtraGameInfo
    )
    return null
  }
}
