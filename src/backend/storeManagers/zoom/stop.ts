import { GameStatus } from 'common/types'

// Native Zoom games are spawned through callRunner with the app name as the
// abort id, so the kill handler can stop them. Wine games run under a shared
// prefix, which has to be shut down explicitly.
export function stopNeedsWineShutdown(isNative: boolean): boolean {
  return !isNative
}

export function stoppedGameStatus(appName: string): GameStatus {
  return { appName, runner: 'zoom', status: 'done' }
}
