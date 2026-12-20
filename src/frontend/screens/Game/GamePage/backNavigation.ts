export interface GamePageBackNavigation {
  to: string
  state?: { restoreLibraryState: true }
}

export function getGamePageBackNavigation(
  locationState?: { fromDM?: boolean } | null
): GamePageBackNavigation {
  if (locationState?.fromDM) {
    return { to: '/download-manager' }
  }

  return {
    to: '/',
    state: { restoreLibraryState: true }
  }
}
