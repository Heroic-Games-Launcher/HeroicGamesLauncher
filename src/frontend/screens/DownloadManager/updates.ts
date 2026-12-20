import type {
  DMQueueElement,
  DownloadManagerState,
  GameInfo,
  GameStatus,
  Runner
} from 'common/types'
import { supportsCapability } from 'common/runnerCapabilities'

type UpdateRowState = 'available' | 'queued' | 'updating' | 'paused' | 'failed'

export interface StartedUpdate {
  game: GameInfo
  startedAt: number
  /** True while the updateGame call is still in flight (modal disables it). */
  pending?: boolean
}

export interface UpdateRow {
  key: string
  game: GameInfo
  title: string
  state: UpdateRowState
  isCurrent: boolean
  queueElement?: DMQueueElement
}

const ACTIVE_LIBRARY_STATUSES: GameStatus['status'][] = [
  'queued',
  'updating',
  'installing',
  'repairing',
  'moving'
]

function getGameDisplayTitle(game: GameInfo): string {
  return game.overrides?.title || game.title
}

// Compare runner+appName; only fall back to appName alone when either runner
// is unavailable, so same-appName copies from different stores never collide.
function runnersMatch(left?: Runner, right?: Runner): boolean {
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

function resolveUpdateGames(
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

function findQueueElement(
  queueElements: DMQueueElement[],
  game: GameInfo
): { element: DMQueueElement; index: number } | undefined {
  const index = queueElements.findIndex(
    (el) =>
      el.params.appName === game.app_name &&
      runnersMatch(el.params.runner, game.runner)
  )
  if (index < 0) return undefined
  return { element: queueElements[index], index }
}

function getUpdateRowState(args: {
  game: GameInfo
  queueElements: DMQueueElement[]
  queueState: DownloadManagerState
  libraryStatus: GameStatus[]
  failed: boolean
}): Pick<UpdateRow, 'state' | 'isCurrent' | 'queueElement'> {
  const { game, queueElements, queueState, libraryStatus, failed } = args
  const queueMatch = findQueueElement(queueElements, game)

  if (queueMatch) {
    const { element, index } = queueMatch
    const isCurrent = index === 0

    if (isCurrent) {
      if (
        queueState === 'paused' ||
        queueState === 'idle' ||
        element.status === 'paused'
      ) {
        return { state: 'paused', isCurrent: true, queueElement: element }
      }
      return { state: 'updating', isCurrent: true, queueElement: element }
    }

    if (
      (Boolean(element.pausedAt) && !element.status) ||
      element.status === 'paused'
    ) {
      return { state: 'paused', isCurrent: false, queueElement: element }
    }

    return { state: 'queued', isCurrent: false, queueElement: element }
  }

  const activeStatus = libraryStatus.some(
    (status) =>
      status.appName === game.app_name &&
      runnersMatch(status.runner, game.runner) &&
      ACTIVE_LIBRARY_STATUSES.includes(status.status)
  )
  if (activeStatus) {
    return { state: 'queued', isCurrent: false }
  }

  if (failed) {
    return { state: 'failed', isCurrent: false }
  }

  return { state: 'available', isCurrent: false }
}

function hasFinishedOutcome(
  finished: DMQueueElement[],
  appName: string,
  runner: Runner | undefined,
  startedAt: number,
  status: 'done' | 'error'
): boolean {
  return finished.some(
    (el) =>
      el.type === 'update' &&
      el.params.appName === appName &&
      runnersMatch(el.params.runner, runner) &&
      el.status === status &&
      el.endTime >= startedAt
  )
}

export function buildUpdateRows(args: {
  gameUpdates: string[]
  libraries: GameInfo[][]
  queueElements: DMQueueElement[]
  queueState: DownloadManagerState
  libraryStatus: GameStatus[]
  startedUpdates: Record<string, StartedUpdate>
  finished: DMQueueElement[]
  locale?: string
}): UpdateRow[] {
  const {
    gameUpdates,
    libraries,
    queueElements,
    queueState,
    libraryStatus,
    startedUpdates,
    finished,
    locale
  } = args

  const baseGames = resolveUpdateGames(
    gameUpdates,
    libraries,
    queueElements,
    libraryStatus
  )
  const entries = new Map<string, { game: GameInfo; forceQueued?: boolean }>()
  for (const game of baseGames) {
    entries.set(game.app_name, { game })
  }

  for (const [appName, started] of Object.entries(startedUpdates)) {
    const failed = hasFinishedOutcome(
      finished,
      appName,
      started.game.runner,
      started.startedAt,
      'error'
    )
    const done = hasFinishedOutcome(
      finished,
      appName,
      started.game.runner,
      started.startedAt,
      'done'
    )

    if (failed) {
      if (!entries.has(appName)) {
        entries.set(appName, { game: started.game })
      }
      continue
    }

    if (done) {
      entries.delete(appName)
      continue
    }

    if (started.pending) {
      if (!entries.has(appName)) {
        entries.set(appName, { game: started.game })
      }
      continue
    }

    // The updateGame call resolved but the queue/store may not have caught up
    // yet. Keep the row non-actionable even when an entry already exists,
    // until a finished outcome arrives.
    const existing = entries.get(appName)
    entries.set(appName, {
      game: existing?.game ?? started.game,
      forceQueued: true
    })
  }

  const rows = Array.from(entries.values()).map(({ game, forceQueued }) => {
    const started = startedUpdates[game.app_name]
    const failed = started
      ? hasFinishedOutcome(
          finished,
          game.app_name,
          started.game.runner,
          started.startedAt,
          'error'
        )
      : false
    const rowState = getUpdateRowState({
      game,
      queueElements,
      queueState,
      libraryStatus,
      failed
    })

    if (forceQueued && rowState.state === 'available') {
      return {
        key: game.app_name,
        game,
        title: getGameDisplayTitle(game),
        ...rowState,
        state: 'queued' as const
      }
    }

    return {
      key: game.app_name,
      game,
      title: getGameDisplayTitle(game),
      ...rowState
    }
  })

  rows.sort((a, b) => a.title.localeCompare(b.title, locale))
  return rows
}

export function isActionableRow(row: UpdateRow): boolean {
  return row.state === 'available' || row.state === 'failed'
}
