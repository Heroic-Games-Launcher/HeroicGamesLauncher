import './index.css'

import React, {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react'

import {
  getGameInfo,
  getInstallInfoResult,
  getStoreName,
  sendKill
} from 'frontend/helpers'
import { launch, updateGame, install } from 'frontend/helpers/library'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import ContextProvider from 'frontend/state/ContextProvider'
import {
  BackButton,
  CachedImage,
  Panel,
  TabPanel,
  Tabs,
  UpdateComponent
} from 'frontend/components/UI'
import type { TabItem } from 'frontend/components/UI/Tabs'
import { SteamDLCInfo } from 'common/types/steam'
import { GogDlcCatalogEntry } from 'common/types/gog'

import {
  ExtraInfo,
  GameInfo,
  GameSettings,
  Runner,
  WikiInfo,
  InstallInfo,
  GameAchievement
} from 'common/types'
import { supportsCapability } from 'common/runnerCapabilities'

import { hasProgress } from 'frontend/hooks/hasProgress'
import ErrorComponent from 'frontend/components/UI/ErrorComponent'
import Anticheat from 'frontend/components/UI/Anticheat'
import AppErrorPanel, {
  type AppErrorMenuAction
} from 'frontend/components/UI/AppErrorPanel'
import { ArrowLeft, Brush, RefreshCw, Trash2 } from 'lucide-react'

import { hasStatus } from 'frontend/hooks/hasStatus'
import {
  getMissingInstallInfoAction,
  isGoodieInstallInfo,
  retryInstallInfoLookup
} from './installInfo'
import GameContext from '../GameContext'
import { GameContextType } from 'frontend/types'
import {
  Achievements,
  CompatibilityInfo,
  Description,
  DownloadSizeInfo,
  GameActions,
  GameBadges,
  GameDetails,
  GameMedia,
  GameStatus,
  HLTB,
  InstalledInfo,
  ReportIssue,
  Requirements,
  Scores,
  WikiLink
} from './components'
import SteamLoginBanner, {
  useSteamDataFailures
} from './components/SteamLoginBanner'
import { hasAnticheatInfo } from 'frontend/hooks/hasAnticheatInfo'
import { hasHelp } from 'frontend/hooks/hasHelp'
import { useKnownFixes } from 'frontend/hooks/hasKnownFixes'
import { openInstallGameModal } from 'frontend/state/InstallGameModal'
import useSettingsContext from 'frontend/hooks/useSettingsContext'
import SettingsContext from 'frontend/screens/Settings/SettingsContext'
import useGlobalState from 'frontend/state/GlobalStateV2'
import { LaunchOptionSelector } from 'frontend/screens/Settings/components'
import GameDlcList, { getOwnedDlcs } from 'frontend/components/GameDlcList'

type GameTab =
  | 'overview'
  | 'info'
  | 'dlcs'
  | 'achievements'
  | 'extra'
  | 'requirements'

export default React.memo(function GamePage(): JSX.Element | null {
  const { appName, runner } = useParams() as { appName: string; runner: Runner }
  const location = useLocation() as {
    state: { fromDM: boolean; gameInfo: GameInfo }
    pathname: string
    search: string
    hash: string
  }
  const navigate = useNavigate()
  const { t, i18n } = useTranslation('gamepage')
  const { t: tGlobal } = useTranslation()

  const { gameInfo: locationGameInfo } = location.state

  const [wikiInfo, setWikiInfo] = useState<WikiInfo | null>(null)

  const {
    epic,
    gog,
    gameUpdates,
    platform,
    refreshLibrary,
    showDialogModal,
    connectivity
  } = useContext(ContextProvider)

  const { settingsModalProps } = useGlobalState.keys('settingsModalProps')

  hasHelp(
    'gamePage',
    t('help.title.gamePage', 'Game Page'),
    <p>
      {t(
        'help.content.gamePage',
        'Show all game details and actions. Use the 3 dots menu for more options.'
      )}
    </p>
  )

  const [gameInfo, setGameInfo] = useState(locationGameInfo)
  const [gameSettings, setGameSettings] = useState<GameSettings | null>(null)

  const { status, folder, statusContext } = hasStatus(gameInfo)
  const gameAvailable = gameInfo.is_installed && status !== 'notAvailable'

  const [progress, previousProgress] = hasProgress(appName, runner)
  const steamFailures = useSteamDataFailures(appName, runner)

  const [extraInfo, setExtraInfo] = useState<ExtraInfo | null>(
    gameInfo.extra || null
  )
  const [achievements, setAchievements] = useState<GameAchievement[]>([])
  const hasAchievements = achievements && achievements.length > 0
  const achievementPercentage = hasAchievements
    ? Math.round(
        (achievements.filter((x) => x.date_unlocked).length /
          achievements.length) *
          100
      )
    : 0

  const [notInstallable, setNotInstallable] = useState<boolean>(false)
  const [installInfoUnavailable, setInstallInfoUnavailable] =
    useState<boolean>(false)
  const [installInfoError, setInstallInfoError] = useState<string | null>(null)
  const [gameInstallInfo, setGameInstallInfo] = useState<InstallInfo | null>(
    null
  )
  const ownedDlcs = useMemo(
    () => getOwnedDlcs(gameInstallInfo),
    [gameInstallInfo]
  )

  const [hasError, setHasError] = useState<{
    error: boolean
    message: unknown
  }>({ error: false, message: '' })
  const [playClicked, setPlayClicked] = useState(false)

  const applyInstallInfo = useCallback(
    (info: InstallInfo) => {
      // Zoom lists the available files in the install modal instead of marking
      // a zero-size manifest as a goodie.
      if (runner !== 'zoom' && isGoodieInstallInfo(info)) {
        setNotInstallable(true)
        setInstallInfoError(null)
        setInstallInfoUnavailable(false)
        return
      }

      setGameInstallInfo(info)
      setInstallInfoError(null)
      setInstallInfoUnavailable(false)
    },
    [runner]
  )

  const anticheatInfo = hasAnticheatInfo(gameInfo)

  const knownFixes = useKnownFixes(appName, runner)

  const isWin = platform === 'win32'
  const isLinux = platform === 'linux'
  const isMac = platform === 'darwin'
  const isSideloaded = runner === 'sideload'

  const isInstalling = status === 'installing'
  const isImporting = status === 'importing'
  const isPlaying = status === 'playing'
  const isUpdating = status === 'updating'
  const isQueued = status === 'queued'
  const isReparing = status === 'repairing'
  const isMoving = status === 'moving'
  const isUninstalling = status === 'uninstalling'
  const isSyncing = status === 'syncing-saves'
  const isLaunching = status === 'launching'
  const isInstallingWinetricksPackages = status === 'winetricks'
  const isInstallingRedist = status === 'redist'
  const notAvailable = !gameAvailable && gameInfo.is_installed
  const notSupportedGame =
    gameInfo.runner !== 'sideload' &&
    !!gameInfo.thirdPartyManagedApp &&
    !gameInfo.isEAManaged &&
    !gameInfo.isUbisoftManaged
  const isOffline = connectivity.status !== 'online'
  const notPlayableOffline = isOffline && !gameInfo.canRunOffline

  const backRoute = location.state?.fromDM ? '/download-manager' : '/library'

  const storage: Storage = window.localStorage

  const [currentTab, setCurrentTab] = useState<GameTab>('overview')

  // Hide a background that never loads
  const [backgroundFailed, setBackgroundFailed] = useState(false)
  useEffect(() => setBackgroundFailed(false), [appName])

  const [dlcs, setDlcs] = useState<SteamDLCInfo[]>([])
  // Fresh on open, cached within the page
  const loadDlcs = useCallback(
    async (noCache = false) => {
      if (runner !== 'steam') {
        setDlcs([])
        return
      }
      try {
        setDlcs(await window.api.getSteamDlcInfo(appName, noCache))
      } catch {
        setDlcs([])
      }
    },
    [appName, runner]
  )

  // Opening, or returning from the store page
  useEffect(() => {
    void loadDlcs(true)
  }, [loadDlcs])

  // GOG: all DLCs, owned or not
  const [gogCatalog, setGogCatalog] = useState<GogDlcCatalogEntry[]>([])
  useEffect(() => {
    setGogCatalog([])
    if (runner !== 'gog' || isOffline) return
    let cancelled = false
    window.api
      .getGOGDlcCatalog(appName)
      .then((catalog) => {
        if (!cancelled) setGogCatalog(catalog)
      })
      .catch(() => null)
    return () => {
      cancelled = true
    }
  }, [appName, runner, isOffline])

  const previousIsPlaying = useRef<boolean>(isPlaying)
  useEffect(() => {
    const updateAchievements = async () => {
      if (!isPlaying && previousIsPlaying.current)
        window.api.clearAchievementCache(appName)
      // Only Aurelia localizes achievements by the UI language
      setAchievements(
        await window.api.getAchievements(
          appName,
          runner,
          runner === 'steam' ? i18n.language : undefined
        )
      )
    }

    updateAchievements()
    previousIsPlaying.current = isPlaying
  }, [isPlaying, appName, i18n.language])

  useEffect(() => {
    const updateGameInfo = async () => {
      if (status) {
        const newInfo = await getGameInfo(appName, runner)
        if (newInfo) {
          setGameInfo(newInfo)
        }
        setExtraInfo(
          await window.api.getExtraInfo(
            appName,
            runner,
            runner === 'steam' ? i18n.language : undefined
          )
        )
      }
    }
    updateGameInfo()
  }, [status, gog.library, epic.library, isMoving, i18n.language])

  useEffect(() => {
    const updateConfig = async () => {
      if (gameInfo && status) {
        const {
          install,
          thirdPartyManagedApp,
          is_mac_native = undefined
        } = { ...gameInfo }

        const installPlatform =
          install.platform || (is_mac_native && isMac ? 'Mac' : 'Windows')

        if (
          runner !== 'sideload' &&
          !notSupportedGame &&
          !notInstallable &&
          !thirdPartyManagedApp &&
          !isOffline
        ) {
          getInstallInfoResult(appName, runner, installPlatform)
            .then(({ info, error }) => {
              if (!info) {
                const action = getMissingInstallInfoAction(runner)

                if (action === 'ignore') {
                  // Steam fails when logged out
                  window.api.logError(
                    `Steam install info unavailable for ${appName}, possibly not logged in`
                  )
                  return
                }

                if (action === 'install-info-unavailable') {
                  window.api.logError(
                    `Install info unavailable for ${appName} (${runner})`
                  )
                  setInstallInfoError(error ?? null)
                  setInstallInfoUnavailable(true)
                  return
                }

                throw new Error('Cannot get game info')
              }
              applyInstallInfo(info)
            })
            .catch((error) => {
              console.error(error)
              window.api.logError(`${`${error}`}`)
              // Keep Steam page usable
              if (runner === 'steam') return
              if (
                getMissingInstallInfoAction(runner) ===
                'install-info-unavailable'
              ) {
                setInstallInfoError(`${error}`)
                setInstallInfoUnavailable(true)
                return
              }
              setHasError({ error: true, message: `${error}` })
            })
        }

        try {
          const gameSettings = await window.api.requestGameSettings(appName)
          setGameSettings(gameSettings)
        } catch (error) {
          setHasError({ error: true, message: error })
          window.api.logError(`${error}`)
        }
      }
    }
    updateConfig()
  }, [
    status,
    epic.library,
    gog.library,
    gameInfo,
    settingsModalProps.isOpen,
    isOffline
  ])

  useEffect(() => {
    window.api.getWikiGameInfo(gameInfo.title, appName, runner).then((info) => {
      // Scores come from their own providers, so keep the wiki info even when
      // PCGamingWiki/AppleGamingWiki/HowLongToBeat have nothing for the game.
      const hasScores = Boolean(
        info?.scores?.metacritic?.score || info?.scores?.opencritic?.score
      )

      if (
        info &&
        (info.applegamingwiki ||
          info.howlongtobeat ||
          info.pcgamingwiki ||
          hasScores)
      ) {
        setWikiInfo(info)
      }
    })
  }, [appName])

  useEffect(() => {
    // when the user clicks the Play button, we disable it so the user can't click it again
    // once we receive the "launching" status update we can safely unset this state
    if (status === 'launching') setPlayClicked(false)
  }, [status])

  function handleUpdate() {
    if (gameInfo.runner !== 'sideload')
      updateGame({ appName, runner, gameInfo })
  }

  // Refresh only the install info lookup; this must never start an install.
  const retryInstallInfo = useCallback(async () => {
    if (!gameInfo?.install) return

    const installPlatform =
      gameInfo.install.platform ||
      (gameInfo.is_mac_native && isMac ? 'Mac' : 'Windows')

    let retryError: string | null = null

    try {
      const info = await retryInstallInfoLookup(async () => {
        const result = await getInstallInfoResult(
          appName,
          runner,
          installPlatform
        )
        retryError = result.error ?? null
        return result.info
      }, applyInstallInfo)

      if (!info && retryError) {
        setInstallInfoError(retryError)
        setInstallInfoUnavailable(true)
      }
    } catch (error) {
      console.error(error)
      window.api.logError(`${error}`)
      setInstallInfoError(`${error}`)
      setInstallInfoUnavailable(true)
    }
  }, [appName, applyInstallInfo, gameInfo, isMac, runner])

  const handleRefreshLibrary = async () => {
    await refreshLibrary({ checkForUpdates: true, runInBackground: false })
    void retryInstallInfo()
  }

  const handleClearCache = async () => {
    window.localStorage.removeItem('updates')
    window.api.clearCache(true)
    await refreshLibrary({ runInBackground: true })
    void retryInstallInfo()
  }

  const handleResetHeroic = () => {
    showDialogModal({
      title: tGlobal(
        'translation:settings.advanced.title.resetHeroic',
        'Reset Heroic'
      ),
      message: tGlobal(
        'translation:error.reset-heroic.message',
        "Reset Heroic removes Heroic's settings and per-game configurations, then restarts the app. Installed games, game prefixes, downloaded files and store logins are kept."
      ),
      buttons: [
        {
          text: tGlobal('translation:box.yes'),
          variant: 'dangerSubtle',
          onClick: window.api.resetHeroic
        },
        { text: tGlobal('translation:box.no') }
      ]
    })
  }

  function handleModal() {
    openInstallGameModal({ appName, runner, gameInfo })
  }

  let hasUpdate = false

  const settingsContextValues = useSettingsContext({
    appName,
    gameInfo,
    runner
  })

  if (gameInfo && gameInfo.install && settingsContextValues) {
    const {
      runner,
      art_background,
      install: { platform: installPlatform },
      is_installed
    } = gameInfo
    const title = gameInfo.overrides?.title || gameInfo.title
    const art_cover = gameInfo.overrides?.art_cover || gameInfo.art_cover

    hasUpdate =
      supportsCapability(runner, 'update') &&
      is_installed &&
      gameUpdates?.includes(appName)

    const installInfoGameTitle =
      gameInfo.overrides?.title ||
      gameInfo.title ||
      tGlobal('translation:error.unknown-game', 'Unknown game')
    const installInfoStore = gameInfo.runner
      ? getStoreName(
          gameInfo.runner,
          tGlobal('translation:error.unknown-store', 'Unknown store')
        )
      : tGlobal('translation:error.unknown-store', 'Unknown store')
    const installInfoRunner =
      gameInfo.runner || tGlobal('translation:error.unknown-runner', 'Unknown')
    const gameRoute = `${location.pathname}${location.search}${location.hash}`
    const showInstallInfoError = installInfoUnavailable && !is_installed

    const installInfoMenuBefore: AppErrorMenuAction[] = [
      {
        id: 'refresh-library',
        label: tGlobal(
          'translation:generic.library.refresh',
          'Refresh library'
        ),
        icon: RefreshCw,
        onSelect: handleRefreshLibrary
      },
      {
        id: 'clear-cache',
        label: tGlobal(
          'translation:settings.clear-cache',
          'Clear Heroic cache'
        ),
        icon: Brush,
        onSelect: handleClearCache
      }
    ]

    const installInfoMenuAfter: AppErrorMenuAction[] = [
      {
        id: 'back-to-library',
        label: tGlobal('translation:error.back-to-library', 'Back to library'),
        icon: ArrowLeft,
        mirror: true,
        onSelect: () => navigate(backRoute)
      },
      {
        id: 'reset-heroic',
        label: tGlobal('translation:settings.reset-heroic', 'Reset Heroic'),
        icon: Trash2,
        onSelect: handleResetHeroic,
        separated: true,
        danger: true
      }
    ]

    /*
    Other Keys:
    t('box.stopInstall.title')
    t('box.stopInstall.message')
    t('box.stopInstall.keepInstalling')
    */

    if (hasError.error) {
      if (
        hasError.message !== undefined &&
        typeof hasError.message === 'string'
      )
        window.api.logError(hasError.message)
      const message =
        typeof hasError.message === 'string'
          ? hasError.message
          : t('generic.error', 'Unknown error')
      return <ErrorComponent message={message} />
    }

    const isMacNative = ['osx', 'Mac'].includes(installPlatform ?? '')
    const isLinuxNative = ['linux', 'Linux'].includes(installPlatform ?? '')

    const contextValues: GameContextType = {
      appName,
      gameInfo,
      runner,
      gameSettings,
      gameInstallInfo,
      gameExtraInfo: extraInfo,
      is: {
        installing: isInstalling,
        importing: isImporting,
        installingWinetricksPackages: isInstallingWinetricksPackages,
        installingRedist: isInstallingRedist,
        launching: isLaunching || playClicked,
        linux: isLinux,
        linuxNative: isLinuxNative,
        mac: isMac,
        macNative: isMacNative,
        moving: isMoving,
        native: isWin || isMacNative || isLinuxNative,
        notAvailable,
        notInstallable,
        notSupportedGame,
        playing: isPlaying,
        queued: isQueued,
        reparing: isReparing,
        sideloaded: isSideloaded,
        syncing: isSyncing,
        uninstalling: isUninstalling,
        updating: isUpdating,
        win: isWin,
        notPlayableOffline: notPlayableOffline
      },
      statusContext,
      status,
      wikiInfo
    }

    const hasExtraInfo =
      wikiInfo?.howlongtobeat || wikiInfo?.steamInfo?.compatibilityLevel

    const hasRequirements = extraInfo ? extraInfo.reqs.length > 0 : false

    const hasDlcs =
      runner === 'steam'
        ? dlcs.length > 0
        : ownedDlcs.length > 0 || gogCatalog.length > 0

    const genres =
      [extraInfo?.genres, wikiInfo?.pcgamingwiki?.genres].find((list) =>
        list?.some((genre) => genre.trim() !== '')
      ) ?? []

    const tabs: TabItem<GameTab>[] = [
      { value: 'overview', label: t('game.info', 'Info') },
      {
        value: 'info',
        label: t('game.installation', 'Installation')
      }
    ]

    if (hasDlcs) {
      tabs.push({ value: 'dlcs', label: t('game.dlcs', 'DLCs') })
    }

    if (hasAchievements) {
      tabs.push({
        value: 'achievements',
        label: t('game.achievements', 'Achievements')
      })
    }

    if (hasExtraInfo) {
      tabs.push({ value: 'extra', label: t('game.extra_info', 'Extra') })
    }

    if (hasRequirements) {
      tabs.push({
        value: 'requirements',
        label: t('game.requirements', 'System requirements')
      })
    }

    const activeTab = tabs.some((tab) => tab.value === currentTab)
      ? currentTab
      : 'overview'

    let wikiLink = <></>
    if (knownFixes && knownFixes.wikiLink) {
      wikiLink = <WikiLink wikiLink={knownFixes.wikiLink} />
    }

    if (!title) {
      return <UpdateComponent />
    }

    return (
      <SettingsContext.Provider value={settingsContextValues}>
        <GameContext.Provider value={contextValues}>
          <div className="gameConfigContainer">
            {!!(extraInfo?.background || art_background || art_cover) &&
              !backgroundFailed && (
                <CachedImage
                  src={extraInfo?.background || art_background || art_cover}
                  // Missing hero: try the header
                  fallback={art_cover}
                  className="backgroundImage"
                  onFinalError={() => setBackgroundFailed(true)}
                />
              )}
            <div className="gamePage__scrim" />

            <div className="gamePage__scroller">
              <BackButton
                className="gamePage__back"
                to={backRoute}
                label={t('button.backToLibrary', 'Back to library')}
                iconOnly
              />

              <div className="gamePage__content">
                {runner === 'steam' && (
                  <SteamLoginBanner
                    appName={appName}
                    failures={steamFailures}
                  />
                )}
                <section className="gamePage__hero">
                  <div className="gamePage__heroMain">
                    <h1 className="gamePage__title">{title}</h1>
                    <GameBadges
                      gameInfo={gameInfo}
                      genres={genres}
                      runner={runner}
                      extraInfo={extraInfo}
                    />
                    <Description />

                    {showInstallInfoError && (
                      <div className="gamePage__installError">
                        <AppErrorPanel
                          variant="inline"
                          title={tGlobal(
                            'translation:error.install-info.title',
                            'Install info unavailable'
                          )}
                          subtitle={tGlobal(
                            'translation:error.install-info.description',
                            "Heroic couldn't load the install information for {{game}} from {{store}}.",
                            {
                              game: installInfoGameTitle,
                              store: installInfoStore
                            }
                          )}
                          error={installInfoError || undefined}
                          route={gameRoute}
                          context={[
                            {
                              label: tGlobal(
                                'translation:error.context.game',
                                'Game'
                              ),
                              value: installInfoGameTitle
                            },
                            {
                              label: tGlobal(
                                'translation:error.context.store',
                                'Store'
                              ),
                              value: installInfoStore
                            },
                            {
                              label: tGlobal(
                                'translation:error.context.runner',
                                'Runner'
                              ),
                              value: installInfoRunner
                            }
                          ]}
                          primaryAction={{
                            label: tGlobal(
                              'translation:error.install-info.try-again',
                              'Try again'
                            ),
                            icon: RefreshCw,
                            onClick: retryInstallInfo
                          }}
                          menuActionsBefore={installInfoMenuBefore}
                          menuActionsAfter={installInfoMenuAfter}
                        />
                      </div>
                    )}

                    <GameActions
                      gameInfo={gameInfo}
                      handlePlay={handlePlay}
                      handleInstall={handleInstall}
                      handleUpdate={handleUpdate}
                      hasUpdate={hasUpdate}
                      hideMainButton={showInstallInfoError}
                    />

                    {!showInstallInfoError && (
                      <GameStatus gameInfo={gameInfo} progress={progress} />
                    )}
                    <LaunchOptionSelector showTitle={false} />
                    {wikiLink}
                  </div>

                  <GameMedia gameInfo={gameInfo} />
                </section>

                <Panel tone="glass" padding="lg" className="gamePage__tabs">
                  <Tabs
                    items={tabs}
                    value={activeTab}
                    onChange={setCurrentTab}
                    aria-label={t('game.tabs', 'Game information')}
                    gamepadNavigation
                  />

                  <TabPanel
                    value={activeTab}
                    index="overview"
                    className="overviewTab"
                  >
                    <div className="gamePage__infoColumns">
                      <GameDetails
                        gameInfo={gameInfo}
                        showPlayStats={!notInstallable}
                        achievementPercentage={
                          hasAchievements ? achievementPercentage : undefined
                        }
                      />
                      <Scores gameInfo={gameInfo} />
                    </div>
                    <ReportIssue gameInfo={gameInfo} />
                  </TabPanel>

                  <TabPanel value={activeTab} index="info" className="infoTab">
                    <DownloadSizeInfo gameInfo={gameInfo} />
                    <InstalledInfo gameInfo={gameInfo} />
                  </TabPanel>

                  <TabPanel value={activeTab} index="dlcs" className="dlcsTab">
                    <GameDlcList
                      gameInfo={gameInfo}
                      dlcs={ownedDlcs}
                      steamDlcs={dlcs}
                      gogCatalog={gogCatalog}
                      onSteamChange={() => loadDlcs()}
                    />
                  </TabPanel>

                  <TabPanel
                    value={activeTab}
                    index="achievements"
                    className="achievementsTab"
                  >
                    <Achievements achievements={achievements} />
                  </TabPanel>

                  <TabPanel
                    value={activeTab}
                    index="extra"
                    className="extraTab"
                  >
                    <HLTB />
                    <CompatibilityInfo gameInfo={gameInfo} />
                  </TabPanel>

                  <TabPanel
                    value={activeTab}
                    index="requirements"
                    className="requirementsTab"
                  >
                    <Requirements />
                  </TabPanel>
                </Panel>

                <Anticheat
                  anticheatInfo={anticheatInfo}
                  appName={gameInfo.app_name}
                  runner={gameInfo.runner}
                />
              </div>
            </div>
          </div>
        </GameContext.Provider>
      </SettingsContext.Provider>
    )
  }
  return <UpdateComponent />

  async function handlePlay(gameInfo: GameInfo) {
    if (isPlaying || isUpdating) {
      return sendKill(appName, gameInfo.runner)
    }

    setPlayClicked(true)
    await launch({
      appName,
      t,
      runner: gameInfo.runner,
      hasUpdate,
      showDialogModal,
      notPlayableOffline
    })
    setPlayClicked(false)
  }

  async function handleInstall(is_installed: boolean) {
    if (isQueued) {
      storage.removeItem(appName)
      return window.api.removeFromDMQueue(appName)
    }

    if (!is_installed && !isInstalling) {
      return handleModal()
    }

    if (!folder) {
      return
    }

    if (gameInfo.runner === 'sideload') return

    return install({
      gameInfo,
      installPath: folder,
      isInstalling,
      previousProgress,
      progress,
      t,
      showDialogModal: showDialogModal
    })
  }
})
