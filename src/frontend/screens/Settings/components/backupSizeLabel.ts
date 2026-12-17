import { DisplayUnits, formatSize } from 'common/format'

export function backupSizeLabel(gib: number, units: DisplayUnits) {
  return formatSize(gib * 1024 ** 3, units)
}
