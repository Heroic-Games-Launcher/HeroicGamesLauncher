import { join } from 'path'

import type {
  SideloadPreset,
  SideloadPresetLauncher
} from 'common/sideload_presets'

type LauncherPreset = SideloadPreset & { launcher: SideloadPresetLauncher }

interface CandidatePathsOptions {
  isWindows: boolean
  winePrefix?: string
  programFiles?: string
  programFilesX86?: string
}

/**
 * Where the executable of a launcher preset may live.
 *
 * On Windows the candidates are resolved against the Program Files folders; in
 * a Wine prefix they are relative to the prefix' `drive_c` (and to `pfx/drive_c`
 * for Proton prefixes). Returns an empty list for web presets.
 */
export function getPresetCandidatePaths(
  preset: SideloadPreset,
  {
    isWindows,
    winePrefix,
    programFiles,
    programFilesX86
  }: CandidatePathsOptions
): string[] {
  if (!preset.launcher) {
    return []
  }

  const candidates = (preset as LauncherPreset).launcher.exeCandidates

  if (isWindows) {
    return candidates.flatMap((candidate) => {
      const match = /^(Program Files \(x86\)|Program Files)[/\\](.+)$/.exec(
        candidate
      )
      if (!match) {
        return []
      }
      const base =
        match[1] === 'Program Files (x86)'
          ? (programFilesX86 ?? 'C:\\Program Files (x86)')
          : (programFiles ?? 'C:\\Program Files')
      return [join(base, match[2])]
    })
  }

  if (!winePrefix) {
    return []
  }

  return [
    join(winePrefix, 'pfx', 'drive_c'),
    join(winePrefix, 'drive_c')
  ].flatMap((root) => candidates.map((candidate) => join(root, candidate)))
}
