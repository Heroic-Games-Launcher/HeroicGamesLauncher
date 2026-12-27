import { heroicDataPath, toolsPath } from 'backend/constants/paths'
import { storeDirectory } from 'backend/storePaths'
import { join } from 'path'

export const gogdlConfigPath = join(
  heroicDataPath,
  'gogdlConfig',
  'heroic_gogdl'
)
export const gogSupportPath = join(gogdlConfigPath, 'gog-support')
export const gogRedistPath = join(toolsPath, 'redist', 'gog')
const gogStorePath = storeDirectory('gogConfigStore', 'gog_store')
export const gogConfigPath = join(gogStorePath, 'config.json')
export const gogInstalledConfigPath = join(
  storeDirectory('gogInstalledGamesStore', 'gog_store'),
  'installed.json'
)
export const gogdlAuthConfig = join(gogStorePath, 'auth.json')
