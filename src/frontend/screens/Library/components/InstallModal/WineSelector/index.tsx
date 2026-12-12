import {
  SelectField,
  ToggleSwitch,
  TextInputField,
  PathSelectionBox,
  Icon,
  Divider
} from 'frontend/components/UI'
import React, { useEffect, useMemo, useState } from 'react'
import { WineInstallation } from 'common/types'
import { Trans, useTranslation } from 'react-i18next'
import { removeSpecialcharacters } from 'frontend/helpers'
import { TriangleAlert } from 'lucide-react'
import { WineVersionListItem } from 'frontend/screens/Settings/components/WineVersionSelector'
import { MenuItem } from '@mui/material'
import { useAwaited } from 'frontend/hooks/useAwaited'
import { repickWineVersion } from './selectDefaultWineVersion'

type Props = {
  setWineVersion: (newVersion: WineInstallation | undefined) => void
  setWinePrefix: (newPrefix: string) => void
  setCrossoverBottle: React.Dispatch<React.SetStateAction<string>>
  winePrefix: string
  crossoverBottle: string
  wineVersionList: WineInstallation[]
  wineVersion: WineInstallation | undefined
  title?: string
  appName: string
  initiallyOpen?: boolean
  noDetails?: boolean
  userPickedWineVersion: boolean
  onWineVersionPicked: () => void
  useSharedPrefix: boolean
  setUseSharedPrefix: (value: boolean) => void
  preferredWineType?: WineInstallation['type']
}

export default function WineSelector({
  setWinePrefix,
  setWineVersion,
  winePrefix,
  wineVersionList,
  wineVersion,
  title = 'sideload',
  crossoverBottle,
  setCrossoverBottle,
  initiallyOpen,
  appName,
  noDetails = false,
  userPickedWineVersion,
  onWineVersionPicked,
  useSharedPrefix,
  setUseSharedPrefix,
  preferredWineType
}: Props) {
  const { t, i18n } = useTranslation('gamepage')

  const globalConfig = useAwaited(window.api.requestAppSettings)

  const sharedToggleDescription = useMemo(() => {
    if (!globalConfig) return ''
    return `${globalConfig.wineVersion.name}\n${globalConfig.defaultWinePrefix}`
  }, [globalConfig])

  useEffect(() => {
    if (!globalConfig) return

    if (useSharedPrefix) {
      setWinePrefix(globalConfig.winePrefix)
      setWineVersion(globalConfig.wineVersion)
      setCrossoverBottle(globalConfig.wineCrossoverBottle)
    } else {
      const suggestedPrefix = `${globalConfig.defaultWinePrefixDir}/${removeSpecialcharacters(title ?? appName)}`
      setWinePrefix(suggestedPrefix)
    }
  }, [
    globalConfig,
    useSharedPrefix,
    setWinePrefix,
    setWineVersion,
    setCrossoverBottle,
    title,
    appName
  ])

  useEffect(() => {
    if (!globalConfig || useSharedPrefix) return

    // Presets can ask for a specific Wine flavour (plain Wine on macOS, for
    // example). When one is requested and installed it takes precedence over
    // the configured Game Defaults version.
    const preferredVersion = preferredWineType
      ? wineVersionList.find((version) => version.type === preferredWineType)
      : undefined

    const nextWineVersion = repickWineVersion(
      wineVersion,
      preferredVersion ?? globalConfig.wineVersion,
      wineVersionList,
      userPickedWineVersion
    )

    if (nextWineVersion !== wineVersion) {
      setWineVersion(nextWineVersion)
    }
  }, [
    wineVersion,
    wineVersionList,
    globalConfig,
    setWineVersion,
    useSharedPrefix,
    userPickedWineVersion,
    preferredWineType
  ])

  const showPrefix = wineVersion?.type !== 'crossover'
  const showBottle = wineVersion?.type === 'crossover'

  const mainContent = (
    <>
      <ToggleSwitch
        htmlId="use-shared-wine-config"
        title={t('setting.use-shared-wine-config', 'Use shared Wine prefix')}
        value={useSharedPrefix}
        handleChange={() => setUseSharedPrefix(!useSharedPrefix)}
        description={sharedToggleDescription}
      />
      {useSharedPrefix && (
        <div className="infoBox">
          <Icon glyph={TriangleAlert} size="sm" />
          <Trans
            i18n={i18n}
            i18nKey="setting.warn-use-shared-wine-config"
            ns="gamepage"
          >
            Only use this option if you know what you are doing.
            <br />
            Sharing the same prefix for multiple games can create problems if
            their dependencies are incompatible.
          </Trans>
        </div>
      )}
      {noDetails && <Divider className="sideloadWineDivider" />}
      {showPrefix && (
        <PathSelectionBox
          type="directory"
          onPathChange={setWinePrefix}
          path={winePrefix}
          pathDialogTitle={t('box.wineprefix', 'Select WinePrefix folder')}
          label={t('install.wineprefix', 'WinePrefix')}
          htmlId="setinstallpath"
          noDeleteButton
          disabled={useSharedPrefix}
        />
      )}
      {showBottle && (
        <TextInputField
          label={t('setting.winecrossoverbottle', 'CrossOver bottle')}
          htmlId="crossoverBottle"
          value={crossoverBottle}
          onChange={(newValue) => setCrossoverBottle(newValue)}
          disabled={useSharedPrefix}
        />
      )}

      <SelectField
        label={`${t('install.wineversion')}:`}
        htmlId="wineVersion"
        value={wineVersion?.name || ''}
        disabled={useSharedPrefix || wineVersionList.length === 0}
        onChange={(e) => {
          onWineVersionPicked()
          setWineVersion(
            wineVersionList.find((version) => version.name === e.target.value)
          )
        }}
      >
        {wineVersionList &&
          wineVersionList.map((version, i) => (
            <MenuItem key={i} value={version.name}>
              <WineVersionListItem version={version} />
            </MenuItem>
          ))}
      </SelectField>
    </>
  )

  const [detailsOpen, setDetailsOpen] = useState(!!initiallyOpen)

  if (noDetails) return mainContent

  return (
    <>
      <details open={detailsOpen} onChange={() => setDetailsOpen(detailsOpen)}>
        <summary>
          {t('setting.show-wine-settings', 'Show Wine settings')}
        </summary>
        {mainContent}
      </details>
    </>
  )
}
