import { sep } from 'path'

/** Re-points a value that lived under the old install path to the new one. */
export function remapInstallPath(
  value: string | undefined,
  previousPath: string,
  newInstallPath: string
): string | undefined {
  if (!value || !previousPath) {
    return value
  }

  // Compare against the folder boundary so `/games/Game` does not claim
  // `/games/Game2/start.sh` as its own.
  const base = previousPath.endsWith(sep)
    ? previousPath
    : `${previousPath}${sep}`
  if (value !== previousPath && !value.startsWith(base)) {
    return value
  }

  if (value === previousPath) {
    return newInstallPath
  }

  return `${newInstallPath}${value.slice(previousPath.length)}`
}

export function withInstallPath<
  T extends { appName?: string; install_path: string; executable?: string }
>(installed: T[], appName: string, newInstallPath: string): T[] | undefined {
  const index = installed.findIndex((game) => game.appName === appName)

  if (index === -1) {
    return undefined
  }

  const updated = [...installed]
  const game = installed[index]
  updated[index] = {
    ...game,
    install_path: newInstallPath,
    // The executable is stored as an absolute path, so moving the game without
    // this leaves the launch pointing at the folder it was moved out of.
    executable: remapInstallPath(
      game.executable,
      game.install_path,
      newInstallPath
    )
  }

  return updated
}
