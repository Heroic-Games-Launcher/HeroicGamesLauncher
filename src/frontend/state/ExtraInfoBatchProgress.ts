import { create } from 'zustand'
import { useShallow } from 'zustand/react/shallow'

interface ExtraInfoBatchProgressState {
  isActive: boolean
  totalGames: number
  completedGames: number
  currentGameTitle: string
  cancelRequested: boolean
  startBatch: (total: number) => void
  updateProgress: (completed: number, currentTitle: string) => void
  cancelBatch: () => void
  finishBatch: () => void
}

const useExtraInfoBatchProgressRaw = create<ExtraInfoBatchProgressState>()(
  (set) => ({
    isActive: false,
    totalGames: 0,
    completedGames: 0,
    currentGameTitle: '',
    cancelRequested: false,
    startBatch: (total) =>
      set({
        isActive: true,
        totalGames: total,
        completedGames: 0,
        currentGameTitle: '',
        cancelRequested: false
      }),
    updateProgress: (completed, currentTitle) =>
      set({ completedGames: completed, currentGameTitle: currentTitle }),
    cancelBatch: () => set({ cancelRequested: true }),
    finishBatch: () =>
      set({
        isActive: false,
        totalGames: 0,
        completedGames: 0,
        currentGameTitle: '',
        cancelRequested: false
      })
  })
)

export const isExtraInfoBatchActive = () =>
  useExtraInfoBatchProgressRaw.getState().isActive

export const isExtraInfoBatchCancelled = () =>
  useExtraInfoBatchProgressRaw.getState().cancelRequested

export const startExtraInfoBatch = (total: number) =>
  useExtraInfoBatchProgressRaw.getState().startBatch(total)

export const updateExtraInfoBatchProgress = (
  completed: number,
  currentTitle: string
) =>
  useExtraInfoBatchProgressRaw
    .getState()
    .updateProgress(completed, currentTitle)

export const cancelExtraInfoBatch = () =>
  useExtraInfoBatchProgressRaw.getState().cancelBatch()

export const finishExtraInfoBatch = () =>
  useExtraInfoBatchProgressRaw.getState().finishBatch()

export const useExtraInfoBatchProgress = <T>(
  selector: Parameters<typeof useShallow<ExtraInfoBatchProgressState, T>>[0]
) => useExtraInfoBatchProgressRaw(useShallow(selector))
