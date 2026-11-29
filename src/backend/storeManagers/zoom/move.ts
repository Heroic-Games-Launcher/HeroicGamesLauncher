export function withInstallPath<
  T extends { appName?: string; install_path: string }
>(installed: T[], appName: string, newInstallPath: string): T[] | undefined {
  const index = installed.findIndex((game) => game.appName === appName)

  if (index === -1) {
    return undefined
  }

  const updated = [...installed]
  updated[index] = { ...installed[index], install_path: newInstallPath }

  return updated
}
