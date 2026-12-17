import { useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Alert,
  Button,
  PathSelectionBox,
  SelectField,
  SettingRow,
  ToggleSwitch
} from 'frontend/components/UI'
import { syncSaves } from 'frontend/helpers'
import ContextProvider from 'frontend/state/ContextProvider'
import { SyncType } from 'frontend/types'
import { ProgressDialog } from 'frontend/components/UI/ProgressDialog'
import SettingsContext from '../../SettingsContext'
import TextWithProgress from 'frontend/components/UI/TextWithProgress'
import { MenuItem } from '@mui/material'

interface Props {
  autoSyncSaves: boolean
  isProton?: boolean
  savesPath: string
  setAutoSyncSaves: (value: boolean) => void
  setSavesPath: (value: string) => void
  winePrefix?: string
  savePathFingerprint: string
  savesPathFingerprint: string
  setSavesPathFingerprint: (value: string) => void
  setSavePathIsCustom: (value: boolean) => void
  syncCommands: { name: string; value: string }[]
  featureSupported: boolean
}

export default function LegendarySyncSaves({
  savesPath,
  setSavesPath,
  autoSyncSaves,
  setAutoSyncSaves,
  isProton,
  winePrefix,
  savePathFingerprint,
  savesPathFingerprint,
  setSavesPathFingerprint,
  setSavePathIsCustom,
  syncCommands,
  featureSupported
}: Props) {
  const [isSyncing, setIsSyncing] = useState(false)
  const [isLoading, setLoading] = useState(false)
  const [syncType, setSyncType] = useState('--skip-upload')
  const [manuallyOutput, setManuallyOutput] = useState<string[]>([])
  const [manuallyOutputShow, setManuallyOutputShow] = useState<boolean>(false)
  const [retry, setRetry] = useState(0)
  const [detectError, setDetectError] = useState(false)
  const { t } = useTranslation()
  const { platform } = useContext(ContextProvider)
  const isWin = platform === 'win32'
  const { appName } = useContext(SettingsContext)

  useEffect(() => {
    const setDefaultSaveFolder = async () => {
      const legacy = !savesPathFingerprint
      const stale = !legacy && savesPathFingerprint !== savePathFingerprint
      if (legacy && savesPath.length) {
        setSavesPathFingerprint(savePathFingerprint)
        setSavePathIsCustom(true)
        return
      }
      if (!legacy && !stale && savesPath.length && retry === 0) {
        return
      }
      setLoading(true)
      setDetectError(false)
      try {
        const result = await window.api.detectSavePaths(appName, 'legendary')
        const newSavePath = result.paths as string

        if (result.updated && newSavePath) {
          setSavesPath(newSavePath)
          setSavePathIsCustom(false)
        } else if (!result.cancelled) {
          setDetectError(true)
        }
      } catch (error) {
        window.api.logError(
          `Could not detect save path for ${appName}: ${error}`
        )
      } finally {
        setLoading(false)
      }
    }
    if (featureSupported) setDefaultSaveFolder()
  }, [winePrefix, isProton, retry, savePathFingerprint, savesPathFingerprint])

  async function handleSync() {
    setIsSyncing(true)

    try {
      const result = await syncSaves(savesPath, appName, 'legendary', syncType)
      setManuallyOutput(result.output.split('\n'))
      setManuallyOutputShow(true)
      window.dispatchEvent(new Event('cloud-saves-synced'))
    } catch (error) {
      window.api.logError(`Sync saves failed for ${appName}: ${error}`)
    } finally {
      setIsSyncing(false)
    }
  }

  if (!featureSupported) {
    return (
      <Alert variant="info">
        {t(
          'settings.saves.not_supported',
          'This game does not support cloud saves.'
        )}
      </Alert>
    )
  }

  return (
    <>
      {manuallyOutputShow && (
        <ProgressDialog
          title={'Sync-Saves'}
          progress={manuallyOutput}
          showCloseButton={true}
          onClose={() => {
            setManuallyOutputShow(false)
          }}
          hideProgress
        />
      )}
      {isLoading ? (
        <TextWithProgress
          text={t(
            'info.save-sync.searching',
            'Trying to detect the correct save folder (click to cancel)'
          )}
          onClick={() => {
            window.api.abort(`${appName}-savePath`)
            window.api.cancelSavePathsDetection(appName, 'legendary')
            setLoading(false)
          }}
        />
      ) : (
        <>
          {detectError && (
            <Alert variant="error">
              {t(
                'setting.savefolder.detect-failed',
                'Could not detect the save folder automatically. Select it manually below or check the Heroic log for details.'
              )}
            </Alert>
          )}
          <div className="saveFolderGroup">
            <PathSelectionBox
              htmlId="inputSavePath"
              type="directory"
              onPathChange={(path) => {
                setSavesPath(path)
                setSavePathIsCustom(true)
              }}
              path={savesPath}
              placeholder={t('setting.savefolder.placeholder')}
              pathDialogTitle={t('box.sync.title')}
              canEditPath={!isSyncing}
              label={t('setting.savefolder.title', 'Save folder')}
              info={
                <ul>
                  <li>{t('help.sync.part1')}</li>
                  {!isWin && <li>{t('help.sync.part2')}</li>}
                  <li>{t('help.sync.part4')}</li>
                </ul>
              }
            />

            <Alert
              variant={savesPath ? 'info' : 'warning'}
              actions={
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setRetry(retry + 1)}
                >
                  {t('setting.savefolder.retry', 'Detect again')}
                </Button>
              }
            >
              {savesPath
                ? t(
                    'setting.savefolder.warning',
                    'Please check twice if the path is correct (click to retry)'
                  )
                : t(
                    'setting.savefolder.not-found',
                    'Save folder not found, please select it manually (click to retry)'
                  )}
            </Alert>
          </div>

          <div className="settingsManualSyncRowContainer">
            <SettingRow
              className="settingsManualSyncRow"
              label={t('setting.manualsync.title')}
              description={t('help.sync.part3')}
              htmlFor="selectSyncType"
            >
              <SelectField
                htmlId="selectSyncType"
                onChange={(event) =>
                  setSyncType(event.target.value as SyncType)
                }
                value={syncType}
                disabled={!savesPath.length}
              >
                {syncCommands.map((el, i) => (
                  <MenuItem value={el.value} key={i}>
                    {el.name}
                  </MenuItem>
                ))}
              </SelectField>
              <Button
                variant="ghost"
                data-testid="setSync"
                onClick={async () => handleSync()}
                disabled={isSyncing || !savesPath.length}
              >
                {isSyncing
                  ? t('setting.manualsync.syncing')
                  : t('setting.manualsync.sync')}
              </Button>
            </SettingRow>
          </div>

          <ToggleSwitch
            htmlId="autosync"
            value={autoSyncSaves}
            disabled={!savesPath.length}
            handleChange={() => setAutoSyncSaves(!autoSyncSaves)}
            title={t('setting.autosync')}
          />
        </>
      )}
    </>
  )
}
