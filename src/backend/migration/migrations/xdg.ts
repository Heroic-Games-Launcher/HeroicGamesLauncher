import { remove } from 'fs-extra'
import { existsSync, lstatSync, readdirSync, symlinkSync } from 'graceful-fs'
import { join } from 'path'

import { isLinux } from 'backend/constants/environment'
import {
  appFolder,
  heroicCachePath,
  heroicDataPath,
  heroicIconFolder,
  legacyToolsPath,
  legacyUserDataPath,
  toolsPath
} from 'backend/constants/paths'
import { logWarning } from 'backend/logger'
import { moveIfDestinationMissing } from './xdg_helpers'

import type { Migration } from '..'

// Wine/Proton discovery may pre-create empty subdirectories before migration.
function isEmptyDirectoryTree(path: string): boolean {
  return (
    lstatSync(path).isDirectory() &&
    readdirSync(path).every((entry) => isEmptyDirectoryTree(join(path, entry)))
  )
}

// Keep absolute paths in game settings, desktop launchers and Steam shortcuts valid.
async function moveAndLinkDirectory(legacy: string, destination: string) {
  if (legacy === destination || !existsSync(legacy)) return
  // Leave user-managed symlinks alone.
  if (!lstatSync(legacy).isDirectory()) return

  if (existsSync(destination)) {
    if (!isEmptyDirectoryTree(destination)) {
      logWarning([
        'Skipping XDG migration because destination is in use:',
        destination
      ])
      return
    }
    await remove(destination)
  }

  if (!(await moveIfDestinationMissing(legacy, destination))) return

  try {
    symlinkSync(destination, legacy, 'dir')
  } catch (error) {
    // Another instance may already have created the link.
    if (existsSync(legacy) && lstatSync(legacy).isSymbolicLink()) return
    await moveIfDestinationMissing(destination, legacy)
    throw error
  }
}

export class XdgPathsMigration implements Migration {
  identifier = 'xdg-paths'

  async run() {
    if (!isLinux) return true

    await moveAndLinkDirectory(legacyToolsPath, toolsPath)
    await moveAndLinkDirectory(join(appFolder, 'icons'), heroicIconFolder)

    await Promise.all([
      moveIfDestinationMissing(
        join(appFolder, 'images-cache'),
        join(heroicCachePath, 'images-cache')
      ),
      moveIfDestinationMissing(
        join(appFolder, 'areweanticheatyet.json'),
        join(heroicCachePath, 'areweanticheatyet.json')
      ),
      moveIfDestinationMissing(
        join(appFolder, 'known_fixes.json'),
        join(heroicCachePath, 'known_fixes.json')
      ),
      moveIfDestinationMissing(
        join(appFolder, 'game_overrides_images'),
        join(heroicDataPath, 'game_overrides_images')
      ),
      moveIfDestinationMissing(
        join(appFolder, 'legendaryConfig'),
        join(heroicDataPath, 'legendaryConfig')
      ),
      moveIfDestinationMissing(
        join(appFolder, 'gogdlConfig'),
        join(heroicDataPath, 'gogdlConfig')
      ),
      moveIfDestinationMissing(
        join(appFolder, 'nile_config'),
        join(heroicDataPath, 'nile_config')
      ),
      moveIfDestinationMissing(
        join(legacyUserDataPath, 'gog_store', 'auth.json'),
        join(heroicDataPath, 'gog_store', 'auth.json')
      ),
      moveIfDestinationMissing(
        join(legacyUserDataPath, 'zoom_store', '.zoom.token'),
        join(heroicDataPath, 'zoom_store', '.zoom.token')
      )
    ])

    return true
  }
}
