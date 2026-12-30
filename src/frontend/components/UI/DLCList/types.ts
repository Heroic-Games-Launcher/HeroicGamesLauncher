export interface DLCListItem {
  id: string
  title: string
  checked: boolean
  // Toggle cannot be changed
  disabled?: boolean
  // Bytes; omitted hides the size
  size?: number
  sizeLoading?: boolean
  // Replaces size, e.g. "Not owned"
  note?: string
  imageUrl?: string
  imageFallbackUrl?: string
  // External store URL, opened in-app
  storeUrl?: string
  storeLabel?: string
  // Not owned: badge, buy link, locked
  notOwned?: boolean
}
