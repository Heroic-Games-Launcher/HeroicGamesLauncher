import {
  faDownload,
  faHardDrive,
  faSpinner
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { MenuItem } from '@mui/material'

import classNames from 'classnames'
import {
  GameInfo,
  GameStatus,
  InstallInfo,
  InstallPlatform,
  Runner,
  WineInstallation
} from 'common/types'
import {
  SelectiveDownload,
  DLCInfo as LegendaryDLCInfo
} from 'common/types/legendary'
import { BuildItem, DLCInfo as GOGDLCInfo } from 'common/types/gog'
import { ZoomInstallInfo } from 'common/types/zoom'
import {
  carryZoomSelection,
  hasSelectedGameFile,
  shouldShowZoomCollections,
  ZoomFileGroups
} from 'common/zoomFiles'
import { PathSelectionBox, ToggleSwitch } from 'frontend/components/UI'
import Anticheat from 'frontend/components/UI/Anticheat'
import {
  ModalHeader,
  ModalFooter,
  ModalContent
} from 'frontend/components/UI/Modal'
import Button from 'frontend/components/UI/Button'
import SelectField from 'frontend/components/UI/SelectField'
import {
  getProgress,
  size,
  getInstallInfo,
  writeConfig,
  getPreferredInstallLanguage
} from 'frontend/helpers'
import { install } from 'frontend/helpers/library'
import ContextProvider from 'frontend/state/ContextProvider'
import { InstallProgress } from 'frontend/types'
import React, {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState
} from 'react'
import { useTranslation } from 'react-i18next'
import { AvailablePlatforms } from '../index'
import { configStore } from 'frontend/helpers/electronStores'
import DLCDownloadListing from './DLCDownloadListing'
import BuildSelector from './BuildSelector'
import GameLanguageSelector from './GameLanguageSelector'
import SteamLibrarySelector from './SteamLibrarySelector'
import { SteamInstallLibrary } from 'common/types/steam'
import { hasAnticheatInfo } from 'frontend/hooks/hasAnticheatInfo'
import BranchSelector from './BranchSelector'
import AnticheatDisabledMessage from './AnticheatDisabledMessage'
import ZoomCollections from './ZoomCollections'
import { openInstallGameModal } from 'frontend/state/InstallGameModal'

interface Props {
  backdropClick: () => void
  appName: string
  runner: Runner
  platformToInstall: InstallPlatform
  setPlatformToInstall: (platform: InstallPlatform) => void
  availablePlatforms: AvailablePlatforms
  winePrefix: string
  crossoverBottle: string
  wineVersion: WineInstallation | undefined
  wineSelectionValid: boolean
  children: React.ReactNode
  gameInfo: GameInfo
}

type DiskSpaceInfo = {
  notEnoughDiskSpace: boolean
  message: string
  validPath: boolean
  validFlatpakPath: boolean
  spaceLeftAfter: string
}

const storage: Storage = window.localStorage

function getUniqueKey(sdl: SelectiveDownload) {
  if (sdl.tags) {
    return sdl.tags.join(',')
  }
  return ''
}

const userHome = configStore.get('userHome', '')

function getDefaultInstallPath() {
  const { defaultInstallPath = `${userHome}/Games/Heroic` } = {
    ...configStore.get_nodefault('settings')
  }
  return defaultInstallPath
}

export default function DownloadDialog({
  backdropClick,
  appName,
  runner,
  platformToInstall,
  setPlatformToInstall,
  availablePlatforms,
  winePrefix,
  wineVersion,
  wineSelectionValid,
  children,
  gameInfo,
  crossoverBottle
}: Props) {
  const previousProgress = JSON.parse(
    storage.getItem(appName) || '{}'
  ) as InstallProgress
  const { libraryStatus, platform, showDialogModal } =
    useContext(ContextProvider)

  const isWin = platform === 'win32'
  const isSteam = runner === 'steam'

  const [
    runnerPartialDownloadCapabilities,
    setRunnerPartialDownloadCapabilities
  ] = useState<{ move: boolean; delete: boolean }>({
    move: false,
    delete: false
  })

  const [gameInstallInfo, setGameInstallInfo] = useState<InstallInfo | null>(
    null
  )
  const [installLanguages, setInstallLanguages] = useState(Array<string>())
  const [installLanguage, setInstallLanguage] = useState('')
  const [languageLocales, setLanguageLocales] = useState<
    Record<string, string> | undefined
  >()

  const [diskSize, setDiskSize] = useState(0)

  const [gameBuilds, setBuilds] = useState<BuildItem[]>([])
  const [selectedBuild, setSelectedBuild] = useState<string | undefined>()

  const [savedBranchPassword, setSavedBranchPassword] = useState<string>('')
  const [branches, setBranches] = useState<Array<string | null>>([])
  const [branch, setBranch] = useState<string | undefined>()

  const [installPath, setInstallPath] = useState(
    previousProgress.folder || getDefaultInstallPath()
  )
  const gameStatus: GameStatus = libraryStatus.filter(
    (game: GameStatus) => game.appName === appName
  )[0]

  const [steamLibraries, setSteamLibraries] = useState<SteamInstallLibrary[]>(
    []
  )

  const [dlcsToInstall, setDlcsToInstall] = useState<string[]>([])
  const [sdls, setSdls] = useState<SelectiveDownload[]>([])
  const [selectedSdls, setSelectedSdls] = useState<{ [key: string]: boolean }>(
    {}
  )
  const [gettingInstallInfo, setGettingInstallInfo] = useState(false)

  const isZoom = runner === 'zoom'
  const [zoomFiles, setZoomFiles] = useState<ZoomFileGroups>({
    game: [],
    extras: []
  })
  const [selectedZoomFiles, setSelectedZoomFiles] = useState<string[]>([])

  function focusPlatformPicker() {
    const picker = document.getElementById('platformPick')
    if (!picker) return

    picker.scrollIntoView({ block: 'center', behavior: 'smooth' })
    picker.focus({ preventScroll: true })
  }

  const handleZoomFileToggle = useCallback((fileId: string) => {
    setSelectedZoomFiles((current) =>
      current.includes(fileId)
        ? current.filter((id) => id !== fileId)
        : [...current, fileId]
    )
  }, [])

  const installFolder = gameStatus?.folder || installPath

  const [spaceLeft, setSpaceLeft] = useState<DiskSpaceInfo>({
    message: '',
    notEnoughDiskSpace: false,
    validPath: true,
    validFlatpakPath: true,
    spaceLeftAfter: ''
  })

  const [previousProgressStrategy, setPreviousProgressStrategy] =
    useState<string>('move')

  const anticheatInfo = hasAnticheatInfo(gameInfo)

  const { i18n, t } = useTranslation('gamepage')
  const { t: tr } = useTranslation()

  const haveSDL = sdls.length > 0

  const sdlList = useMemo(() => {
    const list = []
    if (haveSDL) {
      for (const sdl of sdls) {
        if (sdl.required || selectedSdls[getUniqueKey(sdl)]) {
          if (Array.isArray(sdl.tags)) {
            list.push(...sdl.tags)
          }
        }
      }
    }
    return list
  }, [selectedSdls, sdls])

  useEffect(() => {
    async function get() {
      const branchPassword = await window.api.getPrivateBranchPassword(
        gameInfo.app_name
      )
      setSavedBranchPassword(branchPassword)
    }
    get()
  }, [])

  useEffect(() => {
    async function get() {
      const result =
        await window.api.getRunnerPartialDownloadCapabilities(runner)

      setRunnerPartialDownloadCapabilities(result)

      if (!result.move && result.delete) setPreviousProgressStrategy('delete')
    }
    get()
  }, [])

  const handleSdl = useCallback(
    (sdl: SelectiveDownload, value: boolean) => {
      setSelectedSdls({
        ...selectedSdls,
        [getUniqueKey(sdl)]: value
      })
    },
    [selectedSdls]
  )

  async function confirmInstallBrokenAnticheat(path?: string) {
    const { allowInstallationBrokenAnticheat } =
      await window.api.requestAppSettings()
    const title = t(
      'install.anticheat-warning.title',
      'Anticheat Broken/Denied'
    )
    if (allowInstallationBrokenAnticheat) {
      showDialogModal({
        title,
        message: t(
          'install.anticheat-warning.multiplayer_message',
          'The anticheat support is broken or denied. The game may open but the multiplayer features will not work. Do you want to install it anyway?'
        ),
        buttons: [
          {
            text: t(
              'install.anticheat-warning.install_anyway',
              'Yes (I understand the multiplayer features will not work)'
            ),
            onClick: async () => handleInstall(path, true)
          },
          {
            text: t('install.anticheat-warning.cancel', 'No'),
            onClick: () => null
          }
        ]
      })
    } else {
      showDialogModal({
        title,
        message: <AnticheatDisabledMessage />,
        buttons: [
          {
            text: t('install.anticheat-warning.ok', 'Ok'),
            onClick: () => null
          }
        ]
      })
    }
  }

  async function handleInstall(path?: string, ignoreAnticheat = false) {
    if (!wineSelectionValid) return

    if (isZoom && !hasSelectedGameFile(zoomFiles, selectedZoomFiles)) {
      return
    }

    if (
      anticheatInfo &&
      ['Denied', 'Broken', 'Unknown'].includes(anticheatInfo.status)
    ) {
      if (!ignoreAnticheat) {
        confirmInstallBrokenAnticheat(path)
        return
      }
    }

    backdropClick()

    // Write Default game config with prefix on linux
    if (!isWin) {
      const gameSettings = await window.api.requestGameSettings(appName)

      if (wineVersion) {
        writeConfig({
          appName,
          config: {
            ...gameSettings,
            winePrefix,
            wineVersion,
            wineCrossoverBottle: crossoverBottle
          }
        })
      }
    }

    return install({
      gameInfo,
      installPath: path || installFolder,
      isInstalling: false,
      progress: previousProgress,
      t,
      sdlList,
      installDlcs: dlcsToInstall,
      installLanguage,
      platformToInstall,
      build: selectedBuild,
      branch,
      showDialogModal: () => backdropClick(),
      previousProgressStrategy,
      previousProgress,
      zoomFileIds: selectedZoomFiles
    })
  }

  function handleSwitchToImport() {
    backdropClick()
    openInstallGameModal({
      appName,
      runner,
      gameInfo,
      action: 'import'
    })
  }

  useEffect(() => {
    const getInstInfo = async () => {
      try {
        const fetchedPlatform = platformToInstall
        const fetchedBuild = selectedBuild
        setGettingInstallInfo(true)
        const gameInstallInfo = await getInstallInfo(
          appName,
          runner,
          platformToInstall,
          selectedBuild,
          branch
        )

        const noContent =
          gameInstallInfo?.manifest &&
          gameInstallInfo?.manifest.disk_size === 0 &&
          gameInstallInfo.manifest.download_size === 0

        // Steam: the current platform was auto-selected, but this game has no
        // depots for it (dry-run reports 0 sizes). Fall back to Windows (run via
        // Proton) instead of declaring the game uninstallable.
        if (
          noContent &&
          isSteam &&
          platformToInstall !== 'Windows' &&
          availablePlatforms.some((p) => p.value === 'Windows')
        ) {
          setPlatformToInstall('Windows')
          return
        }

        if (noContent && !isZoom) {
          showDialogModal({
            showDialog: true,
            title: t(
              'label.game.not-installable-game',
              'Game is NOT Installable'
            ),
            message: t(
              'status.gog-goodie',
              "This game doesn't appear to be installable. Check downloadable content on https://gog.com/account"
            ),
            buttons: [
              {
                text: tr('box.ok')
              }
            ],
            type: 'MESSAGE'
          })
          backdropClick()
          return
        }

        if (isZoom) {
          const zoomInfo = gameInstallInfo as ZoomInstallInfo | null
          const files = zoomInfo?.files ?? { game: [], extras: [] }
          setZoomFiles(files)
          setSelectedZoomFiles((previous) =>
            carryZoomSelection(files, previous, zoomInfo?.installedFileIds)
          )
        }

        setGameInstallInfo(gameInstallInfo)
        setGettingInstallInfo(false)

        // Prevent condition when user changes the platform before we reach this point
        if (
          platformToInstall !== fetchedPlatform ||
          fetchedBuild !== selectedBuild
        ) {
          return
        }
        const dlcs: string[] = []
        if (
          gameInstallInfo &&
          'game' in gameInstallInfo &&
          gameInstallInfo.game.owned_dlc
        ) {
          gameInstallInfo.game.owned_dlc.forEach((dlc) =>
            dlcs.push(dlc.app_name)
          )
        }
        setDlcsToInstall(dlcs)
        if (gameInstallInfo && gameInstallInfo.manifest) {
          setDiskSize(gameInstallInfo.manifest?.disk_size ?? 0)
        }

        if (gameInstallInfo) {
          if (
            gameInstallInfo.manifest &&
            'builds' in gameInstallInfo.manifest
          ) {
            const builds = (gameInstallInfo.manifest.builds || [])
              .filter(
                // We either take branch when both are falsy (null | undefined)
                // or when they are equal
                (build) => (!branch && !build.branch) || build.branch === branch
              )
              .sort(
                (a, b) =>
                  new Date(b.date_published).getTime() -
                  new Date(a.date_published).getTime()
              )
            setBuilds(builds)
          }

          const manifest = gameInstallInfo.manifest
          if (
            manifest &&
            'languages' in manifest &&
            manifest.languages?.length
          ) {
            const languages = [...manifest.languages].sort()
            setInstallLanguages(languages)
            // Steam: Aurelia's default goes first
            const preferred =
              'default_language' in manifest
                ? manifest.default_language
                : undefined
            if (!languages.includes(installLanguage)) {
              setInstallLanguage(
                preferred ??
                  getPreferredInstallLanguage(languages, i18n.languages)
              )
            }
            setLanguageLocales(
              'language_locales' in manifest
                ? manifest.language_locales
                : undefined
            )
          } else if (isSteam) {
            // Older Aurelia lists no languages
            setInstallLanguages([])
            setInstallLanguage('')
          }

          if (
            gameInstallInfo.manifest &&
            'game' in gameInstallInfo &&
            'branches' in gameInstallInfo.game
          ) {
            setBranches(gameInstallInfo.game.branches || [])
          }
        }
      } catch (error) {
        showDialogModal({
          type: 'ERROR',
          title: tr('box.error.generic.title', 'Error!'),
          message: `${tr('box.error.generic.message', 'Something Went Wrong!')}
          ${error}`
        })
        backdropClick()
        return
      }
    }
    void getInstInfo()
  }, [
    appName,
    i18n.languages,
    isZoom,
    platformToInstall,
    selectedBuild,
    branch,
    savedBranchPassword
  ])

  useEffect(() => {
    if (!isSteam) return
    let cancelled = false
    void window.api.getSteamInstallLibraries().then((libraries) => {
      if (cancelled) return
      setSteamLibraries(libraries)
      if (!libraries.length) return
      const configuredPath =
        gameInstallInfo &&
        'game' in gameInstallInfo &&
        'path' in gameInstallInfo.game
          ? gameInstallInfo.game.path
          : ''
      const preselected =
        libraries.find((lib) => configuredPath.startsWith(lib.path))?.path ??
        libraries[0].path
      setInstallPath(preselected)
    })
    return () => {
      cancelled = true
    }
  }, [isSteam, gameInstallInfo])

  useEffect(() => {
    const getGameSdl = async () => {
      if (runner === 'legendary') {
        const { sdl_config } = await window.api.getGameOverride()
        if (sdl_config && sdl_config[appName]) {
          const sdl = await window.api.getGameSdl(appName)
          if (sdl.length > 0) {
            setSdls(sdl)
          }
        }
      }
    }
    getGameSdl()
  }, [appName, runner])

  useEffect(() => {
    const getSpace = async () => {
      const { message, free, validPath, validFlatpakPath } =
        await window.api.checkDiskSpace(installPath)
      if (diskSize) {
        let notEnoughDiskSpace = free < diskSize
        let spaceLeftAfter = size(free - Number(diskSize))
        if (previousProgress.folder === installPath) {
          const progress = 100 - getProgress(previousProgress)
          notEnoughDiskSpace = free < (progress / 100) * diskSize

          spaceLeftAfter = size(free - (progress / 100) * diskSize)
        }

        setSpaceLeft({
          message,
          notEnoughDiskSpace,
          validPath,
          validFlatpakPath,
          spaceLeftAfter
        })
      }
    }
    getSpace()
  }, [installPath, diskSize])

  const haveDLCs =
    gameInstallInfo &&
    'game' in gameInstallInfo &&
    gameInstallInfo?.game?.owned_dlc?.length > 0
  const DLCList: Array<GOGDLCInfo | LegendaryDLCInfo> =
    (gameInstallInfo &&
      'game' in gameInstallInfo &&
      gameInstallInfo?.game?.owned_dlc) ||
    []

  const downloadSize = useMemo(() => {
    if (
      gameInstallInfo &&
      gameInstallInfo.manifest &&
      'perLangSize' in gameInstallInfo.manifest &&
      gameInstallInfo.manifest.perLangSize
    ) {
      const languageSize =
        gameInstallInfo?.manifest?.perLangSize[installLanguage]
          ?.download_size ?? 0
      const universalSize =
        gameInstallInfo?.manifest?.perLangSize['*']?.download_size ?? 0

      const dlcSize = DLCList.reduce((acc, dlc) => {
        if (dlcsToInstall.includes(dlc.app_name) && 'perLangSize' in dlc) {
          const languageSize =
            dlc.perLangSize[installLanguage]?.download_size ?? 0
          const universalSize = dlc.perLangSize['*']?.download_size ?? 0
          acc += languageSize + universalSize
        }
        return acc
      }, 0 as number)

      return size(languageSize + universalSize + dlcSize)
    }
    if (gameInstallInfo?.manifest?.download_size) {
      if (
        previousProgress.folder === installPath ||
        previousProgressStrategy === 'move'
      ) {
        const progress = 100 - getProgress(previousProgress)
        return size(
          (progress / 100) * Number(gameInstallInfo.manifest.disk_size)
        )
      }

      return size(Number(gameInstallInfo?.manifest?.download_size))
    }
    return ''
  }, [
    installPath,
    gameInstallInfo,
    installLanguage,
    dlcsToInstall,
    previousProgressStrategy
  ])

  const installSize = useMemo(() => {
    if (
      gameInstallInfo &&
      gameInstallInfo.manifest &&
      'perLangSize' in gameInstallInfo.manifest &&
      gameInstallInfo.manifest.perLangSize
    ) {
      const languageSize =
        gameInstallInfo?.manifest?.perLangSize[installLanguage]?.disk_size ?? 0
      const universalSize =
        gameInstallInfo?.manifest?.perLangSize['*']?.disk_size ?? 0
      const dlcSize = DLCList.reduce((acc, dlc) => {
        if (dlcsToInstall.includes(dlc.app_name) && 'perLangSize' in dlc) {
          const languageSize = dlc.perLangSize[installLanguage]?.disk_size ?? 0
          const universalSize = dlc.perLangSize['*']?.disk_size ?? 0
          acc += languageSize + universalSize
        }
        return acc
      }, 0)
      setDiskSize(languageSize + universalSize + dlcSize)
      return size(languageSize + universalSize + dlcSize)
    }

    if (gameInstallInfo?.manifest?.disk_size) {
      return size(Number(gameInstallInfo?.manifest?.disk_size))
    }

    return ''
  }, [gameInstallInfo, installLanguage, platformToInstall, dlcsToInstall])

  const {
    validPath,
    validFlatpakPath,
    notEnoughDiskSpace,
    message,
    spaceLeftAfter
  } = spaceLeft
  const title = gameInfo?.title

  function getInstallLabel() {
    if (installPath) {
      if (notEnoughDiskSpace) {
        return t('button.force-innstall', 'Force Install')
      } else if (
        !previousProgress.folder ||
        (previousProgress.folder !== installPath &&
          !runnerPartialDownloadCapabilities.move &&
          !runnerPartialDownloadCapabilities.delete)
      ) {
        return t('button.install')
      } else if (previousProgress.folder === installPath) {
        return t('button.continue', 'Continue Download')
      } else if (previousProgressStrategy === 'move') {
        return t('button.move_and_continue', 'Move and Continue Download')
      } else if (previousProgressStrategy === 'delete') {
        return t('button.delete_and_install', 'Delete and Install')
      }
    }
    return t('button.no-path-selected', 'No path selected')
  }

  const zoomGameSelected = hasSelectedGameFile(zoomFiles, selectedZoomFiles)
  const readyToInstall = isZoom
    ? !!installPath &&
      !gettingInstallInfo &&
      validFlatpakPath &&
      zoomGameSelected &&
      wineSelectionValid
    : installPath &&
      !!diskSize &&
      !gettingInstallInfo &&
      validFlatpakPath &&
      wineSelectionValid

  const showDlcSelector =
    ['legendary', 'gog'].includes(runner) && DLCList && DLCList?.length > 0

  return (
    <>
      <ModalHeader>
        {title ? title : '...'}
        {availablePlatforms.map((p) => (
          <FontAwesomeIcon
            className="InstallModal__platformIcon"
            icon={p.icon}
            key={p.value}
          />
        ))}
      </ModalHeader>
      <Anticheat anticheatInfo={anticheatInfo} />
      <ModalContent>
        <div className="InstallModal__sizes">
          <div className="InstallModal__size">
            <FontAwesomeIcon
              className={classNames('InstallModal__sizeIcon', {
                'fa-spin-pulse': !downloadSize
              })}
              icon={downloadSize ? faDownload : faSpinner}
            />
            {downloadSize ? (
              <>
                <div className="InstallModal__sizeLabel">
                  {t('game.downloadSize', 'Download Size')}:
                </div>
                <div className="InstallModal__sizeValue">{downloadSize}</div>
              </>
            ) : (
              `${t('game.getting-download-size', 'Geting download size')}...`
            )}
          </div>
          <div className="InstallModal__size">
            <FontAwesomeIcon
              className={classNames('InstallModal__sizeIcon', {
                'fa-spin-pulse': !downloadSize
              })}
              icon={downloadSize ? faHardDrive : faSpinner}
            />
            {downloadSize ? (
              <>
                <div className="InstallModal__sizeLabel">
                  {t('game.installSize', 'Install Size')}:
                </div>
                <div className="InstallModal__sizeValue">{installSize}</div>
              </>
            ) : (
              `${t('game.getting-install-size', 'Geting install size')}...`
            )}
          </div>
          <div className="InstallModal__size">
            <FontAwesomeIcon
              className="InstallModal__sizeIcon"
              icon={faSpinner}
            />
            <div className="InstallModal__sizeLabel">
              {t('status.totalDownloaded', 'Total Downloaded')}:
            </div>
            <div className="InstallModal__sizeValue">
              {getProgress(previousProgress)}%
            </div>
          </div>
        </div>

        {previousProgress.folder &&
          previousProgress.folder !== installPath &&
          (runnerPartialDownloadCapabilities.move ||
            runnerPartialDownloadCapabilities.delete) && (
            <SelectField
              htmlId="previousProgressStrategySelect"
              value={previousProgressStrategy}
              onChange={(event) =>
                setPreviousProgressStrategy(event.target.value)
              }
              label={t(
                'install.previous_progress_strategy_prompt',
                'What to do with previous partial download?'
              )}
            >
              {runnerPartialDownloadCapabilities.move && (
                <MenuItem key="move" value="move">
                  {t(
                    'install.previous_progress_strategy_options.move',
                    'Move to new path and continue'
                  )}
                </MenuItem>
              )}
              {runnerPartialDownloadCapabilities.delete && (
                <MenuItem key="delete" value="delete">
                  {t(
                    'install.previous_progress_strategy_options.delete',
                    'Delete and download from scratch'
                  )}
                </MenuItem>
              )}
            </SelectField>
          )}
        {installLanguages && installLanguages?.length > 1 && (
          <GameLanguageSelector
            installPlatform={platformToInstall}
            installLanguage={installLanguage}
            setInstallLanguage={setInstallLanguage}
            installLanguages={installLanguages}
            languageLocales={languageLocales}
          />
        )}

        {isSteam ? (
          <SteamLibrarySelector
            libraries={steamLibraries}
            selectedPath={installPath}
            onChange={setInstallPath}
          />
        ) : (
          <PathSelectionBox
            type="directory"
            onPathChange={setInstallPath}
            path={installPath}
            placeholder={getDefaultInstallPath()}
            pathDialogTitle={t('install.path')}
            pathDialogDefaultPath={getDefaultInstallPath()}
            htmlId="setinstallpath"
            label={t('install.path', 'Select Install Path')}
            noDeleteButton
            afterInput={
              downloadSize ? (
                <span className="smallInputInfo">
                  {validPath && validFlatpakPath && (
                    <>
                      <span>
                        {`${t('install.disk-space-left', 'Space Available')}: `}
                      </span>
                      <span>
                        <strong>{`${message}`}</strong>
                      </span>
                      {!notEnoughDiskSpace && (
                        <>
                          <span>
                            {` - ${t(
                              'install.space-after-install',
                              'After Install'
                            )}: `}
                          </span>
                          <span>
                            <strong>{`${spaceLeftAfter}`}</strong>
                          </span>
                        </>
                      )}
                    </>
                  )}
                  {!validPath && (
                    <span className="warning">
                      {`${t(
                        'install.path-not-writtable',
                        'Warning: path might not be writable.'
                      )}`}
                    </span>
                  )}
                  {validPath && !validFlatpakPath && (
                    <span className="error">
                      {`${t(
                        'install.flatpak-path-not-writtable',
                        'Error: Sandbox access not granted to this path, data loss will occur.'
                      )}`}
                    </span>
                  )}
                  {validPath && notEnoughDiskSpace && (
                    <span className="warning">
                      {` (${t(
                        'install.not-enough-disk-space',
                        'Not enough disk space'
                      )})`}
                    </span>
                  )}
                </span>
              ) : null
            }
          />
        )}

        {previousProgress?.folder &&
          previousProgress.folder !== installPath &&
          !runnerPartialDownloadCapabilities.move &&
          !runnerPartialDownloadCapabilities.delete && (
            <span className="warning">
              {`${t(
                'partial_download_warning',
                'Installing to a different location will NOT delete your previous install attempt.'
              )}`}
            </span>
          )}

        {platformToInstall !== 'linux' && branches.length > 1 && (
          <div>
            <BranchSelector
              appName={gameInfo.app_name}
              branches={branches}
              branch={branch}
              setBranch={setBranch}
              savedBranchPassword={savedBranchPassword}
              onPasswordChange={(newPasswd) =>
                setSavedBranchPassword(newPasswd)
              }
            />
          </div>
        )}

        {platformToInstall !== 'linux' && !!gameBuilds.length && (
          <div>
            <BuildSelector
              gameBuilds={gameBuilds}
              selectedBuild={selectedBuild}
              setSelectedBuild={setSelectedBuild}
            />
          </div>
        )}
        {isZoom && shouldShowZoomCollections(zoomFiles) && (
          <ZoomCollections
            files={zoomFiles}
            selectedIds={selectedZoomFiles}
            onToggle={handleZoomFileToggle}
            canChangePlatform={availablePlatforms.length > 1}
            onChangePlatform={focusPlatformPicker}
            onBack={backdropClick}
          />
        )}
        {(haveDLCs || haveSDL) && (
          <div className="InstallModal__sectionHeader">
            {t('sdl.title', 'Select components to Install')}:
          </div>
        )}
        {haveSDL && (
          <div className="InstallModal__sdls">
            {sdls.map((sdl: SelectiveDownload, idx: number) => (
              <label
                key={sdl.name}
                className="InstallModal__toggle toggleWrapper"
              >
                <ToggleSwitch
                  htmlId={`sdls-${idx}`}
                  title={sdl.name}
                  extraClass="InstallModal__toggle--sdl"
                  value={!!sdl.required || !!selectedSdls[getUniqueKey(sdl)]}
                  disabled={sdl.required}
                  handleChange={(e) => handleSdl(sdl, e.target.checked)}
                />
              </label>
            ))}
          </div>
        )}
        {showDlcSelector && (
          <DLCDownloadListing
            DLCList={DLCList}
            dlcsToInstall={dlcsToInstall}
            setDlcsToInstall={setDlcsToInstall}
          />
        )}
        {children}
      </ModalContent>
      <ModalFooter>
        <Button
          onClick={async () => handleInstall()}
          disabled={!readyToInstall}
          icon={
            !readyToInstall ? (
              <FontAwesomeIcon className="fa-spin-pulse" icon={faSpinner} />
            ) : null
          }
        >
          {getInstallLabel()}
        </Button>
        {!isSteam && (
          <Button variant="secondary" onClick={handleSwitchToImport}>
            {t('button.import', 'Import Game')}
          </Button>
        )}
      </ModalFooter>
    </>
  )
}
