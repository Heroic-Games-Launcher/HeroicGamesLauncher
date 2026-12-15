import { useCallback, useEffect, useRef, useState } from 'react'
import { InstallProgress, Runner } from 'common/types'
import { useInstallProgress } from 'frontend/state/InstallProgress'

const storage: Storage = window.localStorage

export const hasProgress = (appName: string, runner: Runner) => {
  const [previousProgress] = useState<InstallProgress>(
    () =>
      JSON.parse(
        storage.getItem(`${appName}_${runner}_progress`) || '{}'
      ) as InstallProgress
  )

  const [currentProgress, setProgress] = useState<InstallProgress>(
    previousProgress ?? {
      bytes: undefined,
      eta: '00:00:00',
      percent: 0
    }
  )

  // A late or resumed update can report a lower counter than the one
  // already shown; never display a percent below the highest shown.
  const maxPercentRef = useRef(previousProgress.percent ?? 0)

  const calculatePercent = useCallback(
    (newProgress: InstallProgress) => {
      let percent = newProgress.percent
      // current/100 * (100-heroic_stored) + heroic_stored
      if (percent && previousProgress.percent) {
        percent = Math.round(
          (percent / 100) * (100 - previousProgress.percent) +
            previousProgress.percent
        )
      }
      if (percent === undefined) {
        return percent
      }
      maxPercentRef.current = Math.max(maxPercentRef.current, percent)
      return maxPercentRef.current
    },
    [previousProgress]
  )

  const installationProgress = useInstallProgress(
    (state) => state[`${appName}_${runner}`]
  )

  const hadInstallationProgressRef = useRef(false)

  // clearInstallProgress removes the store entry on done/error; following
  // that transition restarts the clamp for the next install.
  useEffect(() => {
    if (installationProgress) {
      hadInstallationProgressRef.current = true
      return
    }
    if (hadInstallationProgressRef.current) {
      maxPercentRef.current = 0
      hadInstallationProgressRef.current = false
    }
  }, [installationProgress])

  useEffect(() => {
    if (installationProgress) {
      if (currentProgress.percent !== installationProgress.percent)
        setProgress({
          ...installationProgress,
          percent: calculatePercent(installationProgress)
        })
    }
  }, [
    installationProgress,
    appName,
    runner,
    calculatePercent,
    currentProgress.percent
  ])

  return [currentProgress, previousProgress]
}
