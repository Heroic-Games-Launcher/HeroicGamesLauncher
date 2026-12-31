import { join } from 'path'
import { getXdgStoreDirectory } from 'common/xdg_store'
import {
  appFolder,
  heroicCachePath,
  heroicDataPath,
  heroicStatePath,
  legacyUserDataPath
} from 'backend/constants/paths'

function getXdgRoot(directory: ReturnType<typeof getXdgStoreDirectory>) {
  switch (directory) {
    case 'data':
      return heroicDataPath
    case 'state':
      return heroicStatePath
    case 'cache':
      return heroicCachePath
    default:
      return null
  }
}

export function storeDirectory(storeName: string, cwd: string): string {
  if (process.platform !== 'linux' || process.env.CI === 'e2e') {
    return join(legacyUserDataPath, cwd)
  }
  const root = getXdgRoot(getXdgStoreDirectory(storeName, cwd))
  return join(root ?? appFolder, cwd)
}
