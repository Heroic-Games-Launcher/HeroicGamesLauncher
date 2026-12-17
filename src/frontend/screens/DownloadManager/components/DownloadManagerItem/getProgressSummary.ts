import { InstallProgress } from 'common/types'
import { DisplayUnits, formatSize } from 'common/format'

export function getProgressSummary(
  progress: InstallProgress,
  units: DisplayUnits
): string {
  const percent = `${Math.round(progress.percent ?? 0)}%`

  return progress.bytes === undefined
    ? `(${percent})`
    : `(${formatSize(progress.bytes * 1024 ** 2, units)} · ${percent})`
}

export function rowAmountUnits(
  hasNumericSize: boolean,
  units: DisplayUnits
): DisplayUnits {
  return hasNumericSize ? units : 'mib'
}
