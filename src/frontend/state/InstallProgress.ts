import { create } from 'zustand'
import { useShallow } from 'zustand/react/shallow'

import type { InstallProgress, Runner } from 'common/types'

type StoreType = Record<`${string}_${Runner}`, InstallProgress>

const useInstallProgressRaw = create<StoreType>()(() => ({}))

const storeKey = (appName: string, runner: Runner) =>
  `${appName}_${runner}` as const

/**
 * A resumed download reports its own counter, which can be lower than what was
 * already shown. Keep the highest percent until the install is cleared.
 */
export function mergeProgress(
  previous: InstallProgress | undefined,
  next: InstallProgress
): InstallProgress {
  if (previous?.percent === undefined || next.percent === undefined) {
    return next
  }
  return { ...next, percent: Math.max(previous.percent, next.percent) }
}

window.api.onProgressUpdate((e, { appName, progress, runner }) => {
  if (!progress || !runner) return
  const key = storeKey(appName, runner)
  useInstallProgressRaw.setState({
    [key]: mergeProgress(useInstallProgressRaw.getState()[key], progress)
  })
})

export function clearInstallProgress(appName: string, runner?: Runner) {
  if (!runner) return
  const key = storeKey(appName, runner)
  const state = useInstallProgressRaw.getState()
  if (!(key in state)) return
  const next = { ...state }
  delete next[key]
  useInstallProgressRaw.setState(next)
}

export const useInstallProgress = <T>(
  selector: Parameters<typeof useShallow<StoreType, T>>[0]
) => useInstallProgressRaw(useShallow(selector))
