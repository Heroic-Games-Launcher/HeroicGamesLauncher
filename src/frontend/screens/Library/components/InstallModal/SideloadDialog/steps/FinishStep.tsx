import { InstallPlatform, WineInstallation } from 'common/types'
import { ParsedProtonShorctut } from 'common/types/proton_shorctuts'
import {
  Alert,
  PathSelectionBox,
  TextInputField,
  ToggleSwitch
} from 'frontend/components/UI'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import ProtonShortcuts from 'frontend/components/Sideload/ProtonShortcuts'

type Props = {
  setGameUrl: (val: string) => void
  gameUrl: string
  appPlatform: InstallPlatform
  setCustomUserAgent: (val: string) => void
  customUserAgent: string
  setLaunchFullScreen: (val: boolean) => void
  launchFullScreen: boolean
  winePrefix: string
  wineVersion?: WineInstallation
  setSelectedExe: (val: string) => void
  selectedExe: string
  fileFilters: (installPlatform: InstallPlatform) => Electron.FileFilter[]
  launcherMode?: boolean
  presetTitle?: string
}

export default function FinishStep({
  winePrefix,
  wineVersion,
  appPlatform,
  gameUrl,
  customUserAgent,
  launchFullScreen,
  selectedExe,
  setSelectedExe,
  setGameUrl,
  setCustomUserAgent,
  setLaunchFullScreen,
  fileFilters,
  launcherMode = false,
  presetTitle
}: Props) {
  const { t } = useTranslation('gamepage')

  const [protonShortcuts, setProtonShortcuts] = useState<
    ParsedProtonShorctut[]
  >([])

  const showSideloadExe = appPlatform !== 'Browser'
  function handleGameUrl(url: string) {
    if (!url.startsWith('https://')) {
      return setGameUrl(`https://${url}`)
    }

    setGameUrl(url)
  }

  async function loadProtonShortcuts() {
    if (window.platform !== 'linux' || wineVersion?.type !== 'proton') return
    const shortcuts = await window.api.getProtonShortcuts(winePrefix)
    setProtonShortcuts(shortcuts)
  }

  useEffect(() => {
    loadProtonShortcuts()
  }, [])

  return (
    <div className="sideloadFinish">
      {showSideloadExe && (
        <>
          {launcherMode && (
            <Alert variant="warning" className="sideloadLauncherExeNotice">
              {t(
                'sideload.info.launcher-exe',
                'Heroic identified the executables in this prefix, but this entry must launch the launcher itself ({{title}}). Do not select a game executable here; installed games can be added later with Scan games on the launcher page.',
                { title: presetTitle ?? '' }
              )}
            </Alert>
          )}

          {window.platform === 'linux' && appPlatform === 'Windows' && (
            <ProtonShortcuts
              shortcuts={protonShortcuts}
              selectedExe={selectedExe}
              onSelect={setSelectedExe}
              launcherMode={launcherMode}
              launcherTitle={presetTitle}
            />
          )}

          <PathSelectionBox
            type="file"
            onPathChange={setSelectedExe}
            path={selectedExe}
            placeholder={
              launcherMode
                ? t(
                    'sideload.info.launcher-exe-placeholder',
                    'Launcher executable'
                  )
                : t('sideload.info.exe', 'Select Executable')
            }
            pathDialogTitle={
              launcherMode
                ? t(
                    'box.sideload.launcher-exe',
                    'Select the launcher executable'
                  )
                : t('box.sideload.exe', 'Select Executable')
            }
            pathDialogDefaultPath={winePrefix}
            pathDialogFilters={fileFilters(appPlatform)}
            htmlId="sideload-exe"
            label={
              launcherMode
                ? t('sideload.info.launcher-exe-label', 'Launcher executable')
                : t('sideload.info.exe', 'Select Executable')
            }
            noDeleteButton
          />
        </>
      )}
      {!showSideloadExe && (
        <>
          <TextInputField
            label={t('sideload.info.broser', 'BrowserURL')}
            placeholder={t(
              'sideload.placeholder.url',
              'Paste the Game URL here'
            )}
            onChange={(newValue: string) => handleGameUrl(newValue)}
            htmlId="sideload-game-url"
            value={gameUrl}
          />
          <TextInputField
            label={t('sideload.info.useragent', 'Custom User Agent')}
            placeholder={t(
              'sideload.placeholder.useragent',
              'Write a custom user agent here to be used on this browser app/game'
            )}
            onChange={(newValue: string) => setCustomUserAgent(newValue)}
            htmlId="sideload-user-agent"
            value={customUserAgent}
          />
          <ToggleSwitch
            htmlId="launch-fullscreen"
            value={launchFullScreen}
            handleChange={() => setLaunchFullScreen(!launchFullScreen)}
            title={t(
              'sideload.info.fullscreen',
              'Launch Fullscreen (F11 to exit)'
            )}
          />
        </>
      )}
    </div>
  )
}
