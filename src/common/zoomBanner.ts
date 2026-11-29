// One-time notice for people who already had Zoom games before the store
// graduated from experimental features. New users with an empty library are
// not told anything.
export function showZoomLibraryBanner(
  username?: string,
  zoomGameCount?: number
): boolean {
  return Boolean(username) && (zoomGameCount ?? 0) > 0
}
