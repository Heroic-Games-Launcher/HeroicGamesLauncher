import { GlobalConfig } from 'backend/config'
import { logWarning, LogPrefix } from 'backend/logger'
import {
  installWineVersion,
  updateWineVersionInfos
} from 'backend/wine/manager/utils'
import { notify } from 'backend/dialog/dialog'
import { t } from 'i18next'
import { Repositorys } from 'common/types'
import type { WineVersionInfo } from 'common/types'
import { getSteamRuntimeStatus, runAurelia } from './aurelia'
import { isGptkRunner, selectSteamRuntimeRunner } from './runtime_runner'

const STEAM_WINE_EXIT_DELAY_MS = 10_000
let stopTimer: NodeJS.Timeout | undefined

/** Stop a pending automatic Steam-Wine shutdown. */
export function cancelSteamWineStop(): void {
  if (stopTimer) {
    clearTimeout(stopTimer)
    stopTimer = undefined
  }
}

/** Stop the Steam-Wine client once no game is using it. */
export function scheduleSteamWineStop(isBusy: () => boolean): void {
  cancelSteamWineStop()
  stopTimer = setTimeout(() => {
    stopTimer = undefined
    if (isBusy()) return
    void runAurelia(['steam-wine', 'stop']).catch((error) => {
      logWarning(
        ['Failed to stop the Windows Steam client', String(error)],
        LogPrefix.Steam
      )
    })
  }, STEAM_WINE_EXIT_DELAY_MS)
  stopTimer.unref?.()
}

async function latestWineStaging(): Promise<WineVersionInfo | undefined> {
  const releases = await updateWineVersionInfos(
    true,
    [Repositorys.WINESTAGINGMACOS],
    10
  )
  return releases
    .filter(
      (release) => release.type === 'Wine-Staging-macOS' && !!release.download
    )
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0]
}

/**
 * Pick a Wine for the Windows Steam client. Downloads the latest Wine Staging
 * when none is installed and `allowDownload` is set.
 */
export async function ensureSteamWineRunner(
  allowDownload = true
): Promise<void> {
  const status = await getSteamRuntimeStatus()
  if (status.runnerConfigured && !isGptkRunner(status.runnerPath)) {
    return
  }

  let candidate = selectSteamRuntimeRunner(
    await GlobalConfig.get().getAlternativeWine()
  )
  if (!candidate?.bin && allowDownload) {
    const release = await latestWineStaging()
    if (!release) {
      throw new Error('No Wine Staging release is available to download.')
    }
    notify({ title: release.version, body: t('notify.install.startInstall') })
    const result = await installWineVersion(release, () => {})
    notify({
      title: release.version,
      body:
        result === 'success'
          ? t('notify.install.finished')
          : t('notify.install.error')
    })
    if (result !== 'success') {
      throw new Error(`Failed to install ${release.version}.`)
    }
    candidate = selectSteamRuntimeRunner(
      await GlobalConfig.get().getAlternativeWine()
    )
  }
  if (!candidate?.bin) {
    if (!allowDownload) {
      return
    }
    throw new Error(
      'Could not find a Wine build for the Windows Steam runtime.'
    )
  }
  logWarning(
    ['Configuring the Windows Steam runtime to use', candidate.bin],
    LogPrefix.Steam
  )
  await runAurelia(['config', 'steam-wine-runner', candidate.bin])
}
