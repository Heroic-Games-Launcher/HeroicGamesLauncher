import './index.scss'
import short from 'short-uuid'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  InstallPlatform,
  WineInstallation,
  GameInfo,
  EnviromentVariable
} from 'common/types'
import {
  getSideloadPresetAppName,
  type SideloadPreset
} from 'common/sideload_presets'
import { ModalContent, ModalFooter } from 'frontend/components/UI/Modal'
import Button from 'frontend/components/UI/Button'
import {
  Alert,
  Stepper,
  StepperStep,
  ToggleSwitch
} from 'frontend/components/UI'
import { getGameInfo, getGameSettings, writeConfig } from 'frontend/helpers'
import React, {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react'
import { useTranslation } from 'react-i18next'
import { AvailablePlatforms } from '..'
import fallbackImage from 'frontend/assets/heroic_card.jpg'
import ContextProvider from 'frontend/state/ContextProvider'
import MetadataStep from './steps/MetadataStep'
import InstallationStep from './steps/InstallationStep'
import FinishStep from './steps/FinishStep'
import ImagesStep from './steps/ImagesStep'
import PresetInstallStep, {
  type PresetInstallPhase
} from './steps/PresetInstallStep'
import SideloadAdvanced from '../SideloadAdvanced'
import Winetricks from 'frontend/components/UI/Winetricks'

type Props = {
  availablePlatforms: AvailablePlatforms
  winePrefix: string
  crossoverBottle: string
  wineVersion: WineInstallation | undefined
  platformToInstall: InstallPlatform
  platformSelection: React.ReactNode
  wineSelector?: React.ReactNode
  backdropClick: () => void
  appName?: string
  title: string
  setTitle: (title: string) => void
  preset?: SideloadPreset
  onBackToPresets?: () => void
}

type SupportedSteps = 'meta' | 'images' | 'compat' | 'install' | 'finish'

export default function SideloadDialog({
  availablePlatforms,
  backdropClick,
  winePrefix,
  crossoverBottle,
  wineVersion,
  platformToInstall,
  platformSelection,
  wineSelector,
  appName,
  title,
  setTitle,
  preset,
  onBackToPresets
}: Props) {
  const { t } = useTranslation('gamepage')
  const [activeStep, setActiveStep] = useState(0)
  const [selectedExe, setSelectedExe] = useState('')
  const [gameUrl, setGameUrl] = useState('')
  const [customUserAgent, setCustomUserAgent] = useState('')
  const [launchFullScreen, setLaunchFullScreen] = useState(false)
  const [imageUrl, setImageUrl] = useState('')
  const [heroUrl, setHeroUrl] = useState('')
  const [app_name, setApp_name] = useState(
    preset ? getSideloadPresetAppName(preset) : (appName ?? '')
  )
  const [runningSetup, setRunningSetup] = useState(false)
  const [gameInfo, setGameInfo] = useState<Partial<GameInfo>>({})
  const [addingApp, setAddingApp] = useState(false)
  const [hasSgdbKey, setHasSgdbKey] = useState(false)
  const [environmentOptions, setEnvironmentOptions] = useState<
    EnviromentVariable[]
  >([])
  const [umuGameId, setUmuGameId] = useState('')
  const [winetricksOpen, setWinetricksOpen] = useState(false)
  const [presetPhase, setPresetPhase] = useState<PresetInstallPhase>('idle')
  const [installSilently, setInstallSilently] = useState(true)
  const [presetDownloadProgress, setPresetDownloadProgress] = useState(0)
  const [presetError, setPresetError] = useState('')
  const editMode = Boolean(appName)
  const presetStarted = useRef(false)
  const presetRunId = useRef(0)

  const { refreshLibrary, platform } = useContext(ContextProvider)

  const appPlatform = gameInfo.install?.platform || platformToInstall
  const activePresetId = preset?.id

  useEffect(() => {
    void window.api.steamgriddb.hasApiKey().then(setHasSgdbKey)

    if (appName) {
      void getGameInfo(appName, 'sideload').then((info) => {
        if (!info || info.runner !== 'sideload') {
          return
        }
        setGameInfo(info)
        const {
          art_cover,
          art_square,
          install: { executable, platform },
          title,
          browserUrl,
          customUserAgent,
          launchFullScreen
        } = info

        if (executable && platform) {
          setSelectedExe(executable)
        }

        if (browserUrl) {
          setGameUrl(browserUrl)
        }

        if (customUserAgent) {
          setCustomUserAgent(customUserAgent)
        }

        if (launchFullScreen !== undefined) {
          setLaunchFullScreen(launchFullScreen)
        }

        setTitle(title)
        setImageUrl(art_square || '')
        setHeroUrl(art_cover && art_cover !== art_square ? art_cover : '')
      })
      return
    }

    if (preset) {
      setApp_name(getSideloadPresetAppName(preset))
      if (preset.web) {
        setGameUrl(preset.web.url)
        setCustomUserAgent(preset.web.userAgent ?? '')
        setLaunchFullScreen(preset.web.launchFullScreen ?? false)
      }
      return
    }

    setApp_name(short.generate().toString())
    // Only run on mount: the dialog is remounted for every new app/preset.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!activePresetId || appName) {
      return
    }

    let active = true
    window.api
      .getSideloadPresetArtwork(activePresetId)
      .then(({ square, hero }) => {
        if (!active) {
          return
        }
        setImageUrl(square)
        setHeroUrl(hero)
      })
      .catch(() => {})

    return () => {
      active = false
    }
  }, [activePresetId, appName])

  useEffect(() => {
    if (!activePresetId) {
      return
    }

    return window.api.onPresetDownloadProgress((_, { presetId, progress }) => {
      if (presetId === activePresetId) {
        setPresetDownloadProgress(progress)
      }
    })
  }, [activePresetId])

  async function handleInstall(): Promise<void> {
    setAddingApp(true)
    window.api.addNewApp({
      runner: 'sideload',
      app_name,
      title,
      install: {
        executable: selectedExe,
        platform: gameInfo.install?.platform ?? platformToInstall
      },
      art_cover: heroUrl || imageUrl || fallbackImage,
      is_installed: true,
      art_square: imageUrl || heroUrl || fallbackImage,
      canRunOffline: true,
      browserUrl: gameUrl,
      customUserAgent,
      launchFullScreen,
      presetId: preset?.id
    })

    if (!editMode && !preset) {
      await window.api.writeConfig({
        appName: app_name,
        config: {
          winePrefix,
          wineVersion,
          wineCrossoverBottle: crossoverBottle,
          enviromentOptions: environmentOptions,
          umuGameId
        }
      })
    }

    await refreshLibrary({
      library: 'sideload',
      runInBackground: true,
      checkForUpdates: true
    })
    setAddingApp(false)
    return backdropClick()
  }

  const fileFilters = useCallback((platform: InstallPlatform) => {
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
  }, [])

  const handleRunExe = async () => {
    let exeToRun = ''
    const path = await window.api.openDialog({
      buttonLabel: t('box.select.button', 'Select'),
      properties: ['openFile'],
      title: t('box.runexe.title', 'Select EXE to Run'),
      filters: fileFilters(appPlatform)
    })
    if (path) {
      exeToRun = path
      try {
        setRunningSetup(true)
        const gameSettings = await getGameSettings(app_name, 'sideload')
        if (!gameSettings) {
          return
        }
        const settingsWithAdvanced = {
          ...gameSettings,
          winePrefix,
          wineVersion: wineVersion || gameSettings.wineVersion,
          wineCrossoverBottle: crossoverBottle,
          enviromentOptions: environmentOptions,
          umuGameId
        }
        await writeConfig({
          appName: app_name,
          config: settingsWithAdvanced
        })
        await window.api.runWineCommand({
          commandParts: [exeToRun],
          wait: true,
          protonVerb: 'run',
          gameSettings: settingsWithAdvanced,
          logToApp: { appName: app_name, runner: 'sideload' }
        })
        setRunningSetup(false)
        handleNextStepClick()
      } catch (error) {
        console.log('finished with error', error)
        setRunningSetup(false)
      }
    }
    return
  }

  async function detectAndContinue() {
    if (!preset) {
      return
    }

    setPresetPhase('detecting')
    const executable = await window.api.detectSideloadPresetExecutable(
      preset.id
    )

    if (executable) {
      setSelectedExe(executable)
      setPresetPhase('done')
      goToStep('finish')
      return
    }

    setPresetError('not-found')
    setPresetPhase('error')
  }

  async function startPresetInstall(silentOverride?: boolean) {
    if (!preset?.launcher) {
      return
    }

    const runId = ++presetRunId.current
    const isStale = () => presetRunId.current !== runId

    setPresetError('')
    setPresetDownloadProgress(0)
    setPresetPhase('downloading')

    try {
      await window.api.downloadSideloadPresetInstaller(preset.id)
      if (isStale()) {
        return
      }

      const gameSettings = await getGameSettings(app_name, 'sideload')
      if (!gameSettings) {
        throw new Error('Missing game settings')
      }
      // Windows installers run natively, so no Wine settings are needed there.
      await writeConfig({
        appName: app_name,
        config:
          platform === 'win32'
            ? gameSettings
            : {
                ...gameSettings,
                winePrefix,
                wineVersion: wineVersion || gameSettings.wineVersion,
                wineCrossoverBottle: crossoverBottle,
                enviromentOptions: environmentOptions,
                umuGameId
              }
      })
      if (isStale()) {
        return
      }

      setPresetPhase('running')
      const result = await window.api.runSideloadPresetInstaller(
        preset.id,
        silentOverride ?? installSilently
      )
      if (isStale()) {
        return
      }
      if (result.status === 'error') {
        throw new Error(result.error ?? 'installer-failed')
      }

      await detectAndContinue()
    } catch (error) {
      if (isStale()) {
        return
      }
      setPresetError(String(error))
      setPresetPhase('error')
    }
  }

  function handlePresetContinue() {
    presetRunId.current++
    void detectAndContinue()
  }

  function handlePresetRetry() {
    presetStarted.current = true
    void startPresetInstall()
  }

  function handlePresetRetryInteractive() {
    presetStarted.current = true
    setInstallSilently(false)
    void startPresetInstall(false)
  }

  function handleSelectExecutableManually() {
    goToStep('finish')
  }

  async function handleOpenWinetricks() {
    if (!app_name) {
      return
    }

    const gameSettings = await getGameSettings(app_name, 'sideload')
    if (!gameSettings) {
      return
    }

    await writeConfig({
      appName: app_name,
      config: {
        ...gameSettings,
        winePrefix,
        wineVersion: wineVersion || gameSettings.wineVersion,
        wineCrossoverBottle: crossoverBottle,
        enviromentOptions: environmentOptions,
        umuGameId
      }
    })
    setWinetricksOpen(true)
  }

  function platformIcon() {
    const platformIcon = availablePlatforms.filter(
      (p) => p.name === appPlatform.replace('Mac', 'macOS')
    )[0]?.icon

    return (
      <FontAwesomeIcon
        className="InstallModal__platformIcon"
        icon={platformIcon}
      />
    )
  }

  const shouldShowRunExe = platform !== 'win32' && appPlatform === 'Windows'

  const stepInfo: Record<SupportedSteps, StepperStep> = {
    meta: {
      title: t('sideload.step.meta', 'Metadata'),
      description: t('sideload.step.meta-desc', 'Name and platform')
    },
    images: {
      title: t('sideload.step.images', 'Images'),
      description: t('sideload.step.images-desc', 'Cover and hero art')
    },
    compat: {
      title: t('sideload.step.compat', 'Compatibility'),
      description: t('sideload.step.compat-desc', 'Wine / Proton setup')
    },
    install: {
      title: t('sideload.step.install', 'Installation'),
      description: t('sideload.step.install-desc', 'Run the installer')
    },
    finish: {
      title: t('sideload.step.finish', 'Finish'),
      description: t('sideload.step.finish-desc', 'Executable and options')
    }
  }

  const presetStepInfo: Record<SupportedSteps, StepperStep> = {
    ...stepInfo,
    compat: {
      title: t('sideload.presets.step.setup', 'Setup'),
      description: t(
        'sideload.presets.step.setup-desc',
        'Wine prefix and version'
      )
    },
    install: {
      title: t('sideload.presets.step.install', 'Installation'),
      description: t(
        'sideload.presets.step.install-desc',
        'Download and run the installer'
      )
    },
    finish: {
      title: t('sideload.presets.step.options', 'Options'),
      description: t(
        'sideload.presets.step.options-desc',
        'Executable and launch options'
      )
    }
  }

  const flowSteps: SupportedSteps[] = useMemo(() => {
    if (preset) {
      const steps: SupportedSteps[] = []
      if (preset.kind === 'launcher' && platform !== 'win32') {
        steps.push('compat')
      }
      if (preset.kind === 'launcher') {
        steps.push('install')
      }
      steps.push('finish')
      return steps
    }

    const steps: SupportedSteps[] = ['meta', 'images']
    if (!editMode && shouldShowRunExe) {
      steps.push('compat', 'install')
    }
    steps.push('finish')
    return steps
  }, [preset, platform, editMode, shouldShowRunExe])

  useEffect(() => {
    if (!preset?.launcher) {
      return
    }
    if (flowSteps[activeStep] !== 'install') {
      return
    }
    if (presetStarted.current) {
      return
    }
    presetStarted.current = true
    void startPresetInstall()
    // startPresetInstall reads the current prefix/Wine state. It is guarded by
    // presetStarted, so re-running this effect does not restart the installer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStep, flowSteps, preset])

  const numberOfSteps = flowSteps.length
  const lastStepIndex = numberOfSteps - 1

  function goToStep(step: SupportedSteps) {
    const index = flowSteps.indexOf(step)
    if (index !== -1) {
      setActiveStep(index)
    }
  }

  function handlePreviousStepClick() {
    setActiveStep(Math.max(activeStep - 1, 0))
  }

  function handleNextStepClick() {
    if (activeStep === lastStepIndex) {
      void handleInstall()
      return
    }
    setActiveStep(Math.min(activeStep + 1, lastStepIndex))
  }

  function renderDialogContent(step: SupportedSteps) {
    switch (step) {
      case 'meta':
        return (
          <MetadataStep
            title={title}
            setTitle={setTitle}
            platformSelection={platformSelection}
          />
        )
      case 'images':
        return (
          <ImagesStep
            title={title}
            backdropClick={backdropClick}
            imageUrl={imageUrl}
            setImageUrl={setImageUrl}
            heroUrl={heroUrl}
            setHeroUrl={setHeroUrl}
            hasSgdbKey={hasSgdbKey}
          />
        )
      case 'compat':
        return (
          <div className="sideloadCompatForm">
            {preset?.launcher?.installer.silentArgs && (
              <ToggleSwitch
                htmlId="sideload-silent-install"
                title={t(
                  'sideload.presets.silent-install.title',
                  'Silent installation'
                )}
                description={t(
                  'sideload.presets.silent-install.description',
                  'Run the installer without showing its window. Turn this off if the silent install fails.'
                )}
                value={installSilently}
                handleChange={() => setInstallSilently(!installSilently)}
              />
            )}
            {wineSelector}
            <SideloadAdvanced
              canRunWinetricks={Boolean(
                wineVersion && winePrefix && winePrefix !== '...'
              )}
              onOpenWinetricks={() => void handleOpenWinetricks()}
              environmentOptions={environmentOptions}
              onEnvironmentOptionsChange={setEnvironmentOptions}
              umuGameId={umuGameId}
              onUmuGameIdChange={setUmuGameId}
              showUmuOptions={
                platform === 'linux' && wineVersion?.type === 'proton'
              }
            />
          </div>
        )
      case 'install':
        if (preset?.launcher) {
          return (
            <PresetInstallStep
              appName={app_name}
              presetTitle={preset.title}
              phase={presetPhase}
              downloadProgress={presetDownloadProgress}
              error={presetError}
              onContinue={handlePresetContinue}
              onRetry={handlePresetRetry}
              onCheckAgain={() => void detectAndContinue()}
              onSelectManually={handleSelectExecutableManually}
              canRetryInteractive={Boolean(
                preset?.launcher?.installer.silentArgs
              )}
              onRetryInteractive={handlePresetRetryInteractive}
            />
          )
        }
        return (
          <InstallationStep
            appName={app_name}
            title={title}
            runningSetup={runningSetup}
            handleRunExe={handleRunExe}
            onSkip={handleNextStepClick}
            onFinish={handleInstall}
          />
        )
      case 'finish':
        return (
          <>
            {preset?.noteKey && (
              <Alert variant="info" className="sideloadPresetNote">
                {t(preset.noteKey, '')}
              </Alert>
            )}
            <FinishStep
              appPlatform={appPlatform}
              gameUrl={gameUrl}
              setGameUrl={setGameUrl}
              customUserAgent={customUserAgent}
              setCustomUserAgent={setCustomUserAgent}
              launchFullScreen={launchFullScreen}
              setLaunchFullScreen={setLaunchFullScreen}
              winePrefix={winePrefix}
              wineVersion={wineVersion}
              selectedExe={selectedExe}
              setSelectedExe={setSelectedExe}
              fileFilters={fileFilters}
            />
          </>
        )
    }
  }

  const showNextButton = useMemo(() => {
    const step = flowSteps[activeStep]
    if (step === 'install') {
      // When the executable was already detected, allow going back to Options.
      return preset?.kind === 'launcher' && presetPhase === 'done'
    }
    return true
  }, [flowSteps, activeStep, preset, presetPhase])

  const noAppEntryPoint =
    (appPlatform !== 'Browser' && !selectedExe) ||
    (appPlatform === 'Browser' && !gameUrl)

  const lastStep = lastStepIndex === activeStep

  const presetBusy =
    preset?.kind === 'launcher' &&
    (presetPhase === 'downloading' ||
      presetPhase === 'running' ||
      presetPhase === 'detecting')

  const presetInstallStep =
    preset?.kind === 'launcher' && flowSteps[activeStep] === 'install'

  const canReturnToPresets = Boolean(
    preset && onBackToPresets && activeStep === 0
  )

  return (
    <>
      <ModalContent className="sideloadDialog">
        {flowSteps.length > 1 && (
          <Stepper
            className="sideloadStepper"
            activeStep={activeStep}
            steps={flowSteps.map((step) =>
              preset ? presetStepInfo[step] : stepInfo[step]
            )}
          />
        )}
        <div className="stepContentRenderer">
          {renderDialogContent(flowSteps[activeStep])}
        </div>
      </ModalContent>
      <ModalFooter className="sideload">
        <div className="sideloadFooterMetadata">
          {title}
          {platformIcon()}
        </div>
        <div className="sideloadFooterButtons">
          <Button
            variant="ghost"
            onClick={() => {
              if (canReturnToPresets && onBackToPresets) {
                onBackToPresets()
                return
              }
              handlePreviousStepClick()
            }}
            disabled={
              addingApp ||
              runningSetup ||
              presetBusy ||
              presetInstallStep ||
              (activeStep === 0 && !canReturnToPresets)
            }
          >
            {t('button.back', 'Back')}
          </Button>
          {showNextButton && (
            <Button
              variant="primary"
              onClick={handleNextStepClick}
              disabled={
                (lastStep && noAppEntryPoint) ||
                addingApp ||
                runningSetup ||
                presetBusy
              }
            >
              {lastStep
                ? t('button.finish', 'Finish')
                : t('button.next', 'Next')}
            </Button>
          )}
        </div>
      </ModalFooter>
      {winetricksOpen && (
        <Winetricks
          appName={app_name}
          runner="sideload"
          onClose={() => setWinetricksOpen(false)}
        />
      )}
    </>
  )
}
