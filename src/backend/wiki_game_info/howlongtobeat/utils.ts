import axios from 'axios'
import { logDebug, logError, logInfo, LogPrefix } from 'backend/logger'
import type { Game } from 'common/types/game_manager'

export interface HeroicHowLongToBeatEntry {
  completionist: number
  mainStory: number
  mainExtra: number
  gameId?: number
  gameName?: string
  gameImageUrl?: string
  gameWebLink?: string
}

const HLTB_BASE_URL = 'https://howlongtobeat.com'

async function getGameDataById(
  gameId: string
): Promise<HeroicHowLongToBeatEntry | null> {
  try {
    const gameUrl = `${HLTB_BASE_URL}/game/${gameId}`

    const response = await axios.get(gameUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        Accept:
          'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        Referer: HLTB_BASE_URL,
        'Accept-Encoding': 'gzip, deflate, br',
        Connection: 'keep-alive',
        'Upgrade-Insecure-Requests': '1'
      },
      timeout: 10000,
      validateStatus: (status) => status < 500
    })

    if (response.status !== 200) {
      return null
    }

    // Extract game data from Next.js props
    const html = response.data
    const nextDataMatch = html.match(
      /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/
    )

    if (!nextDataMatch) {
      return null
    }

    const nextData = JSON.parse(nextDataMatch[1])
    const gameData = nextData.props?.pageProps?.game?.data?.game?.[0]

    if (!gameData || !gameData.game_id) {
      return null
    }

    // Values are in seconds, converting to hours
    const mainStory = gameData.comp_main
      ? Math.round(gameData.comp_main / 3600)
      : 0
    const mainExtra = gameData.comp_plus
      ? Math.round(gameData.comp_plus / 3600)
      : 0
    const completionist = gameData.comp_100
      ? Math.round(gameData.comp_100 / 3600)
      : 0

    return {
      mainStory,
      mainExtra,
      completionist,
      gameId: gameData.game_id,
      gameName: gameData.game_name || undefined,
      gameImageUrl: gameData.game_image
        ? `${HLTB_BASE_URL}/games/${gameData.game_image}`
        : undefined,
      gameWebLink: gameData.game_id
        ? `${HLTB_BASE_URL}/game/${gameData.game_id}`
        : undefined
    }
  } catch (error) {
    logError(
      [`Error fetching HLTB game data for ID ${gameId}:`, error],
      LogPrefix.ExtraGameInfo
    )
    return null
  }
}

async function getGogHLTBGameData(
  game: Game
): Promise<HeroicHowLongToBeatEntry | null> {
  const { app_name, title } = game.getGameInfo()
  const { storeUrl } = await game.getExtraInfo()
  if (!storeUrl) return null

  try {
    const response = await axios.get(storeUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        Accept:
          'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Accept-Encoding': 'gzip, deflate, br',
        Connection: 'keep-alive',
        'Upgrade-Insecure-Requests': '1'
      },
      timeout: 10000,
      validateStatus: (status) => status < 500
    })

    if (response.status !== 200) {
      return null
    }

    const html = response.data as string
    const mainStory = Math.round(
      parseFloat(
        html.match(
          /<span class="howlongtobeat-box__time"> ?([\d.]+) h ?<\/span><span class="howlongtobeat-box__name">Main<\/span>/
        )![1]
      )
    )
    const mainExtra = Math.round(
      parseFloat(
        html.match(
          /<span class="howlongtobeat-box__time"> ?([\d.]+) h ?<\/span><span class="howlongtobeat-box__name">Main \+ Sides<\/span>/
        )![1]
      )
    )
    const completionist = Math.round(
      parseFloat(
        html.match(
          /<span class="howlongtobeat-box__time"> ?([\d.]+) h ?<\/span><span class="howlongtobeat-box__name">Completionist<\/span>/
        )![1]
      )
    )

    const hltbId = parseInt(
      html.match(
        /<a target="_blank" href="https:\/\/howlongtobeat.com\/game\/(\d+)">HowLongToBeat<\/a>/
      )![1]
    )

    return {
      mainStory,
      mainExtra,
      completionist,
      gameId: hltbId,
      gameName: title,
      gameWebLink: `${HLTB_BASE_URL}/game/${hltbId}`
    }
  } catch (error) {
    logError(
      [`Error fetching HLTB game data for ID ${app_name}:`, error],
      LogPrefix.ExtraGameInfo
    )
    return null
  }
}

export async function getHowLongToBeat(
  game: Game,
  hltbId?: string
): Promise<HeroicHowLongToBeatEntry | null> {
  const gameInfo = game.getGameInfo()
  if (gameInfo.runner == 'gog') {
    logInfo(
      `Getting HowLongToBeat data for ${gameInfo.title} ${gameInfo.app_name} - ${gameInfo.runner}`,
      LogPrefix.ExtraGameInfo
    )

    const gameData = await getGogHLTBGameData(game)
    if (gameData) {
      return gameData
    }
    logInfo(
      `HLTB ID ${hltbId} not found for ${gameInfo.title}`,
      LogPrefix.ExtraGameInfo
    )
  } else if (hltbId) {
    logInfo(
      `Getting HowLongToBeat data for ${gameInfo.title}${hltbId ? ` (ID: ${hltbId})` : ''} - ${gameInfo.runner}`,
      LogPrefix.ExtraGameInfo
    )

    const gameData = await getGameDataById(hltbId)
    if (gameData) {
      return gameData
    }
    logInfo(
      `HLTB ID ${hltbId} not found for ${gameInfo.title}`,
      LogPrefix.ExtraGameInfo
    )
  }

  logDebug(
    `No HLTB ID available for ${gameInfo.title}, cannot fetch data`,
    LogPrefix.ExtraGameInfo
  )
  return null
}
