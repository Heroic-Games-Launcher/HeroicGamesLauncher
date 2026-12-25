import type { GameInfo, HiddenGame } from 'common/types'
import type { ContextType } from 'frontend/types'

// Hidden unless "Hidden" filter ticked
export const isHiddenByDefault = (game: GameInfo) =>
  !!game.licenseOnly || game.storeStatus === 'removed'

/** Hidden by user or by default. */
export const isGameHidden = (
  game: GameInfo,
  hidden: Pick<ContextType['hiddenGames'], 'list' | 'shown'>
) => {
  const has = (list: HiddenGame[]) =>
    list.some(({ appName }) => appName === game.app_name)
  return has(hidden.list) || (isHiddenByDefault(game) && !has(hidden.shown))
}
