import { InstallPlatform } from 'common/types'

export const SIDELOAD_IMAGE_FILTERS: Electron.FileFilter[] = [
  {
    name: 'Images',
    extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif']
  },
  { name: 'All', extensions: ['*'] }
]

export function getSideloadFileFilters(
  platform: InstallPlatform | undefined
): Electron.FileFilter[] {
  if (!platform) return []
  switch (platform) {
    case 'Windows':
    case 'windows':
    case 'Win32':
      return [
        { name: 'Executables', extensions: ['exe', 'msi'] },
        { name: 'Scripts', extensions: ['bat'] },
        { name: 'All', extensions: ['*'] }
      ]
    case 'linux':
      return [
        { name: 'AppImages', extensions: ['AppImage'] },
        { name: 'Other Binaries', extensions: ['sh', 'py', 'bin'] },
        { name: 'All', extensions: ['*'] }
      ]
    case 'osx':
    case 'Mac':
      return [
        { name: 'Apps', extensions: ['App'] },
        { name: 'Other Binaries', extensions: ['sh', 'py', 'bin'] },
        { name: 'All', extensions: ['*'] }
      ]
    // FIXME: Can these happen?
    case 'Android':
    case 'iOS':
    case 'Browser':
      return []
  }
}

export function toFileUrl(path: string): string {
  const normalized = path.replace(/\\/g, '/')
  const encoded = encodeURI(normalized)
    .replace(/#/g, '%23')
    .replace(/\?/g, '%3F')

  return `file://${encoded.startsWith('/') ? '' : '/'}${encoded}`
}

export function normalizeBrowserUrl(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return ''
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  return `https://${trimmed}`
}

export function isValidBrowserUrl(value: string): boolean {
  const normalized = normalizeBrowserUrl(value)
  if (!normalized) return false
  try {
    const url = new URL(normalized)
    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      Boolean(url.hostname)
    )
  } catch {
    return false
  }
}

export function getPathDirectory(path: string): string {
  const separator = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
  if (separator < 0) return ''
  if (separator === 0) return path.slice(0, 1)
  const prefix = path.slice(0, separator)
  if (/^[A-Za-z]:$/.test(prefix)) return `${prefix}${path[separator]}`
  return prefix
}
