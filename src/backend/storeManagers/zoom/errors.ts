export function installerLookupError(status?: number): string {
  const detail = status ? `HTTP ${status}` : 'network or auth error'
  return `Zoom installer lookup failed (${detail})`
}

export function missingInstallersError(platform: string): string {
  return `No installers available for ${platform} on this product`
}
