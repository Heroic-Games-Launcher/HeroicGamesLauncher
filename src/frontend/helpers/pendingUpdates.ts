import type {
  DMQueueElement,
  GameInfo,
  GameStatus,
  Runner
} from 'common/types'
import { supportsCapability } from 'common/runnerCapabilities'

export const ACTIVE_LIBRARY_STATUSES: GameStatus['status'][] = [
  'queued',
  'updating',
  'installing',
  'repairing',
  'moving'
]

// Compare runner+appName; only fall back to appName alone when either runner
// is unavailable, so same-appName copies from different stores never collide.
export function runnersMatch(left?: Runner, right?: Runner): boolean {
  if (!left || !right) return true
  return left === right
}

function isUpdatableInstalledGame(game: GameInfo): boolean {
  return (
    Boolean(game.is_installed) &&
    !game.install?.is_dlc &&
    supportsCapability(game.runner, 'update')
  )
}

export function resolveUpdateGames(
  gameUpdates: string[],
  libraries: GameInfo[][],
  queueElements: DMQueueElement[],
  libraryStatus: GameStatus[]
): GameInfo[] {
  const allGames = libraries.flat()
  const seen = new Set<string>()
  const games: GameInfo[] = []

  for (const appName of gameUpdates) {
    if (seen.has(appName)) continue
    seen.add(appName)

    const preferredRunner =
      queueElements.find((el) => el.params.appName === appName)?.params
        .runner ??
      libraryStatus.find((status) => status.appName === appName)?.runner

    const candidates = allGames.filter(
      (game) => game.app_name === appName && isUpdatableInstalledGame(game)
    )
    if (!candidates.length) continue

    // Prefer the runner+appName pair already known to the queue/status when
    // two stores happen to share an appName; otherwise keep the first match.
    games.push(
      candidates.find((game) => game.runner === preferredRunner) ??
        candidates[0]
    )
  }

  return games
}

function isInQueueOrActive(
  game: GameInfo,
  queueElements: DMQueueElement[],
  libraryStatus: GameStatus[]
): boolean {
  const inQueue = queueElements.some(
    (el) =>
      el.params.appName === game.app_name &&
      runnersMatch(el.params.runner, game.runner)
  )
  if (inQueue) return true

  return libraryStatus.some(
    (status) =>
      status.appName === game.app_name &&
      runnersMatch(status.runner, game.runner) &&
      ACTIVE_LIBRARY_STATUSES.includes(status.status)
  )
}

export function getPendingUpdates(args: {
  gameUpdates: string[]
  libraries: GameInfo[][]
  queueElements: DMQueueElement[]
  libraryStatus: GameStatus[]
}): GameInfo[] {
  const { gameUpdates, libraries, queueElements, libraryStatus } = args
  return resolveUpdateGames(
    gameUpdates,
    libraries,
    queueElements,
    libraryStatus
  ).filter((game) => !isInQueueOrActive(game, queueElements, libraryStatus))
}
