import './index.scss'

import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import classNames from 'classnames'
import {
  defaultRangeExtractor,
  Range,
  useVirtualizer
} from '@tanstack/react-virtual'

import ContextProvider from 'frontend/state/ContextProvider'
import { sendKill } from 'frontend/helpers'
import { updateGame } from 'frontend/helpers/library'
import { useControllerBattery } from 'frontend/hooks/useControllerBattery'
import { Icon } from 'frontend/components/UI'
import {
  BatteryCharging,
  BatteryFull,
  BatteryLow,
  BatteryMedium
} from 'lucide-react'
import HeroicIcon from 'frontend/assets/heroic-icon.svg?react'

import BackHint from './components/BackHint'
import ConfirmDialog from './components/ConfirmDialog'
import ConsoleCard from './components/ConsoleCard'
import ControllerHints from './components/ControllerHints'
import LaunchOverlay from './components/LaunchOverlay'
import InstallOverlay from './InstallOverlay'
import {
  BTN_R2,
  BTN_SELECT,
  getActionButtonLabel,
  getBackButtonLabel,
  getR2ButtonLabel,
  getSelectButtonLabel
} from './controller'
import {
  isGamepadButtonHeld,
  useCancelOnHold,
  useConsoleGamepadHandler,
  useConsoleGridLayout,
  useGamepadComboHold,
  useGamepadInfo
} from './hooks'

import type { TFunction } from 'i18next'
import type { GameInfo, Runner } from 'common/types'
import type { NestedRecord, StoreStructure } from 'common/types/electron_store'
import { timestampStore } from 'frontend/helpers/electronStores'

type TimestampEntry = StoreStructure['timestampStore'][string]

function getTimestampEntry(
  timestamps: NestedRecord<TimestampEntry>,
  appName: string
): TimestampEntry | undefined {
  let current: TimestampEntry | NestedRecord<TimestampEntry> | undefined =
    timestamps
  for (const part of appName.split('.')) {
    if (
      !current ||
      typeof current !== 'object' ||
      !Object.hasOwn(current, part)
    ) {
      return undefined
    }
    current = (current as NestedRecord<TimestampEntry>)[part]
  }
  return current && typeof current.lastPlayed === 'string'
    ? (current as TimestampEntry)
    : undefined
}

type ConsoleSortMode = 'last_played' | 'alpha_asc' | 'alpha_desc'

const SORT_MODE_ORDER: ConsoleSortMode[] = [
  'last_played',
  'alpha_asc',
  'alpha_desc'
]

type StoreKey = Runner | 'all'

const QUIT_HOLD_MS = 3000

const CANCEL_DOWNLOAD_COPY = {
  update: {
    title: (t: TFunction) => t('console.cancelUpdate.title', 'Cancel update?'),
    message: (t: TFunction) =>
      t(
        'console.cancelUpdate.message',
        'This game is currently downloading. Cancel the ongoing update?'
      )
  },
  install: {
    title: (t: TFunction) =>
      t('console.cancelInstall.title', 'Cancel installation?'),
    message: (t: TFunction) =>
      t(
        'console.cancelInstall.message',
        'This game is currently installing. Cancel the installation?'
      )
  }
} as const

export default function ConsoleMode() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const {
    epic,
    gog,
    amazon,
    steam,
    zoom,
    itchio,
    humbleBundle,
    libraryStatus,
    sideloadedLibrary,
    refreshLibrary,
    refreshing,
    gameUpdates,
    hiddenGames,
    isFullscreen
  } = useContext(ContextProvider)

  // Remembered so leaving console mode restores the previous window state
  // instead of forcing windowed mode on a Steam Deck / `--fullscreen` session.
  const wasFullscreen = useRef(isFullscreen)

  const [activeStore, setActiveStore] = useState<StoreKey>('all')
  const [sortMode, setSortMode] = useState<ConsoleSortMode>('last_played')
  const [filteringByInstalled, setFilteringByInstalled] = useState(true)
  const [focusZone, setFocusZone] = useState<'grid' | 'topBar'>('grid')
  const [focusedIndex, setFocusedIndex] = useState(0)
  const [launchingGame, setLaunchingGame] = useState<GameInfo | null>(null)
  const [installingGame, setInstallingGame] = useState<GameInfo | null>(null)
  const [updateNoticeGame, setUpdateNoticeGame] = useState<GameInfo | null>(
    null
  )
  const [cancelDownloadGame, setCancelDownloadGame] = useState<{
    game: GameInfo
    kind: 'install' | 'update'
  } | null>(null)
  const [queuedNoticeGame, setQueuedNoticeGame] = useState<GameInfo | null>(
    null
  )

  const idle =
    !launchingGame &&
    !installingGame &&
    !updateNoticeGame &&
    !cancelDownloadGame &&
    !queuedNoticeGame

  const { connected: gamepadConnected, layout: controllerLayout } =
    useGamepadInfo()
  const [controllerBattery] = useControllerBattery()
  const backButtonLabel = getBackButtonLabel(controllerLayout)
  const actionButtonLabel = getActionButtonLabel(controllerLayout)

  const cardRefs = useRef<Map<number, HTMLButtonElement>>(new Map())
  const focusedIndexRef = useRef(focusedIndex)
  focusedIndexRef.current = focusedIndex
  const focusFromMouseRef = useRef(false)
  const [scrollerElement, setScrollerElement] = useState<HTMLDivElement | null>(
    null
  )
  const topBarRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    window.api.setFullscreen(true)
    if (
      !refreshing &&
      epic.library.length === 0 &&
      gog.library.length === 0 &&
      amazon.library.length === 0 &&
      zoom.library.length === 0 &&
      itchio.library.length === 0 &&
      steam.library.length === 0 &&
      humbleBundle.library.length === 0
    ) {
      void refreshLibrary({ runInBackground: true })
    }
    return () => {
      window.api.setFullscreen(wasFullscreen.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const allGames = useMemo<GameInfo[]>(() => {
    // Match normal library: respect games hidden from the library view.
    // See https://github.com/Heroic-Games-Launcher/HeroicGamesLauncher/issues/5783
    const hiddenAppNames = new Set(hiddenGames.list.map((game) => game.appName))
    const all: GameInfo[] = [
      ...epic.library,
      ...gog.library,
      ...amazon.library,
      ...steam.library,
      ...zoom.library,
      ...itchio.library,
      ...humbleBundle.library,
      ...sideloadedLibrary
    ]
    return all.filter(
      (g) =>
        !g.install?.is_dlc &&
        !hiddenAppNames.has(g.app_name) &&
        // Validate it's a supported 3rd party app
        // TODO: This should probably be abstracted
        (!g.thirdPartyManagedApp || g.isEAManaged || g.isUbisoftManaged)
    )
  }, [
    epic.library,
    gog.library,
    amazon.library,
    steam.library,
    zoom.library,
    itchio.library,
    humbleBundle.library,
    sideloadedLibrary,
    hiddenGames
  ])

  const visibleGames = useMemo(() => {
    let filteredGames = allGames

    if (filteringByInstalled) {
      filteredGames = filteredGames.filter((g) => g.is_installed)
    }

    if (activeStore !== 'all') {
      filteredGames = filteredGames.filter((g) => g.runner === activeStore)
    }
    const timestamps = timestampStore.getAll()
    const collator = new Intl.Collator()
    return filteredGames.sort((a, b) => {
      if (sortMode === 'last_played') {
        const ta = getTimestampEntry(timestamps, a.app_name)?.lastPlayed ?? ''
        const tb = getTimestampEntry(timestamps, b.app_name)?.lastPlayed ?? ''
        if (!ta && !tb) return collator.compare(a.title, b.title)
        if (!ta) return 1
        if (!tb) return -1
        return collator.compare(tb, ta)
      }
      const cmp = collator.compare(a.title, b.title)
      return sortMode === 'alpha_asc' ? cmp : -cmp
    })
  }, [allGames, filteringByInstalled, activeStore, sortMode])

  const storesWithGames = useMemo(() => {
    const set = new Set<Runner>()
    for (const g of allGames) set.add(g.runner)
    return set
  }, [allGames])

  const storeFilters = useMemo<
    { key: StoreKey; label: string; enabled: boolean }[]
  >(
    () => [
      {
        key: 'all',
        label: t('console.filter.all', 'All'),
        enabled: allGames.length > 0
      },
      {
        key: 'legendary',
        label: 'Epic',
        enabled: storesWithGames.has('legendary')
      },
      { key: 'gog', label: 'GOG', enabled: storesWithGames.has('gog') },
      { key: 'nile', label: 'Amazon', enabled: storesWithGames.has('nile') },
      { key: 'steam', label: 'Steam', enabled: storesWithGames.has('steam') },
      {
        key: 'sideload',
        label: t('console.filter.sideload', 'Other'),
        enabled: storesWithGames.has('sideload')
      },
      { key: 'zoom', label: 'ZOOM', enabled: storesWithGames.has('zoom') },
      {
        key: 'humble-bundle',
        label: 'Humble',
        enabled: storesWithGames.has('humble-bundle')
      },
      {
        key: 'itchio',
        label: 'itch.io',
        enabled: storesWithGames.has('itchio')
      }
    ],
    [t, storesWithGames, allGames.length]
  )

  const enabledStoreKeys = useMemo(
    () => storeFilters.filter((f) => f.enabled).map((f) => f.key),
    [storeFilters]
  )

  useEffect(() => {
    if (activeStore !== 'all' && !enabledStoreKeys.includes(activeStore)) {
      setActiveStore('all')
    }
  }, [enabledStoreKeys, activeStore])

  const { columns, rowHeight, gap } = useConsoleGridLayout(scrollerElement)
  const rowCount = Math.ceil(visibleGames.length / columns)
  const focusedRow =
    focusZone === 'grid' &&
    focusedIndex >= 0 &&
    focusedIndex < visibleGames.length
      ? Math.floor(focusedIndex / columns)
      : null

  const rangeExtractor = useCallback(
    (range: Range) => {
      const indices = defaultRangeExtractor(range)
      if (
        focusedRow !== null &&
        focusedRow >= 0 &&
        focusedRow < range.count &&
        !indices.includes(focusedRow)
      ) {
        indices.push(focusedRow)
        indices.sort((a, b) => a - b)
      }
      return indices
    },
    [focusedRow]
  )

  const rowVirtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => scrollerElement,
    estimateSize: () => rowHeight,
    gap: Math.round(gap),
    overscan: 2,
    paddingStart: 16,
    paddingEnd: 16,
    scrollPaddingStart: 40,
    scrollPaddingEnd: 40,
    rangeExtractor
  })

  useLayoutEffect(() => {
    rowVirtualizer.measure()
  }, [rowVirtualizer, columns, rowHeight, gap])

  useEffect(() => {
    if (visibleGames.length === 0) {
      if (focusedIndex !== 0) {
        focusFromMouseRef.current = false
        setFocusedIndex(0)
      }
      return
    }
    if (focusedIndex < 0) {
      focusFromMouseRef.current = false
      setFocusedIndex(0)
    } else if (focusedIndex >= visibleGames.length) {
      focusFromMouseRef.current = false
      setFocusedIndex(visibleGames.length - 1)
    }
  }, [visibleGames.length, focusedIndex])

  useEffect(() => {
    if (!idle || focusZone !== 'grid') return
    if (focusedIndex < 0 || focusedIndex >= visibleGames.length) return

    if (!focusFromMouseRef.current) {
      const row = Math.floor(focusedIndex / columns)
      rowVirtualizer.scrollToIndex(row, {
        align: 'auto',
        behavior: 'auto'
      })
    }

    const btn = cardRefs.current.get(focusedIndex)
    if (btn && document.activeElement !== btn) {
      btn.focus({ preventScroll: true })
    }
  }, [
    focusZone,
    focusedIndex,
    visibleGames,
    columns,
    idle,
    rowVirtualizer,
    scrollerElement
  ])

  const cycleStore = useCallback(
    (direction: 1 | -1) => {
      if (enabledStoreKeys.length === 0) return
      focusFromMouseRef.current = false
      const idx = enabledStoreKeys.indexOf(activeStore)
      const next =
        (idx + direction + enabledStoreKeys.length) % enabledStoreKeys.length
      setActiveStore(enabledStoreKeys[next])
    },
    [enabledStoreKeys, activeStore]
  )

  const quit = useCallback(() => navigate('/'), [navigate])
  const returnFocusToCard = useCallback(() => {
    cardRefs.current
      .get(focusedIndexRef.current)
      ?.focus({ preventScroll: true })
  }, [])

  const activateGame = useCallback(
    (game: GameInfo) => {
      if (!idle) return
      const status = libraryStatus.find(
        (g) => g.appName === game.app_name
      )?.status
      if (status === 'queued') {
        setQueuedNoticeGame(game)
        return
      }
      if (status === 'installing') {
        setCancelDownloadGame({ game, kind: 'install' })
        return
      }
      if (status === 'updating') {
        setCancelDownloadGame({ game, kind: 'update' })
        return
      }
      if (!game.is_installed) {
        setInstallingGame(game)
        return
      }
      if (gameUpdates.includes(game.app_name)) {
        setUpdateNoticeGame(game)
        return
      }
      setLaunchingGame(game)
    },
    [idle, libraryStatus, gameUpdates]
  )

  const handleUpdateFromNotice = useCallback(() => {
    if (!updateNoticeGame) return
    const game = updateNoticeGame
    setUpdateNoticeGame(null)
    if (game.runner !== 'sideload') {
      void updateGame({
        appName: game.app_name,
        runner: game.runner as Runner,
        gameInfo: game
      })
    }
  }, [updateNoticeGame])

  const handleLaunchWithoutUpdate = useCallback(() => {
    if (!updateNoticeGame) return
    const game = updateNoticeGame
    setUpdateNoticeGame(null)
    setLaunchingGame(game)
  }, [updateNoticeGame])

  const dismissUpdateNotice = useCallback(() => {
    setUpdateNoticeGame(null)
    returnFocusToCard()
  }, [])

  const handleCancelDownload = useCallback(() => {
    if (!cancelDownloadGame) return
    const { game } = cancelDownloadGame
    setCancelDownloadGame(null)
    void sendKill(game.app_name, game.runner)
  }, [cancelDownloadGame])

  const dismissCancelDownload = useCallback(() => {
    setCancelDownloadGame(null)
    returnFocusToCard()
  }, [])

  const handleRemoveFromQueue = useCallback(() => {
    if (!queuedNoticeGame) return
    const game = queuedNoticeGame
    setQueuedNoticeGame(null)
    window.localStorage.removeItem(game.app_name)
    void window.api.removeFromDMQueue(game.app_name)
  }, [queuedNoticeGame])

  const dismissQueuedNotice = useCallback(() => setQueuedNoticeGame(null), [])

  const enterTopBar = useCallback(() => {
    focusFromMouseRef.current = false
    const first = topBarRef.current?.querySelector<HTMLButtonElement>(
      'button:not(:disabled)'
    )
    setFocusZone('topBar')
    first?.focus({ preventScroll: true })
  }, [])

  const enterGrid = useCallback(() => {
    if (visibleGames.length === 0) return
    focusFromMouseRef.current = false
    const target = Math.max(0, Math.min(focusedIndex, visibleGames.length - 1))
    setFocusZone('grid')
    setFocusedIndex(target)
    cardRefs.current.get(target)?.focus({ preventScroll: true })
  }, [focusedIndex, visibleGames.length])

  const moveTopBar = useCallback((delta: 1 | -1) => {
    const root = topBarRef.current
    if (!root) return
    const btns = Array.from(
      root.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')
    )
    if (btns.length === 0) return
    const active = document.activeElement as HTMLButtonElement | null
    const idx = active ? btns.indexOf(active) : -1
    const next = idx === -1 ? 0 : (idx + delta + btns.length) % btns.length
    btns[next].focus({ preventScroll: true })
  }, [])

  const moveGrid = useCallback(
    (direction: 'up' | 'down' | 'left' | 'right') => {
      focusFromMouseRef.current = false
      if (visibleGames.length === 0) {
        if (direction === 'up') enterTopBar()
        return
      }
      const last = visibleGames.length - 1
      switch (direction) {
        case 'right':
          setFocusedIndex((i) => Math.min(i + 1, last))
          break
        case 'left':
          setFocusedIndex((i) => Math.max(i - 1, 0))
          break
        case 'down':
          setFocusedIndex((i) => Math.min(i + columns, last))
          break
        case 'up':
          if (focusedIndex < columns) {
            enterTopBar()
          } else {
            setFocusedIndex((i) => Math.max(i - columns, 0))
          }
          break
      }
    },
    [visibleGames.length, columns, focusedIndex, enterTopBar]
  )

  const onTopBarKeyDown = (e: React.KeyboardEvent) => {
    if (!idle) return

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      e.stopPropagation()
      enterGrid()
      return
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      e.stopPropagation()
      moveTopBar(e.key === 'ArrowRight' ? 1 : -1)
    }
  }

  const onGridKeyDown = (e: React.KeyboardEvent) => {
    if (visibleGames.length === 0 || !idle) return

    if (e.key === 'ArrowRight') {
      e.preventDefault()
      e.stopPropagation()
      moveGrid('right')
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      e.stopPropagation()
      moveGrid('left')
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      e.stopPropagation()
      moveGrid('down')
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      e.stopPropagation()
      moveGrid('up')
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      const g = visibleGames[focusedIndex]
      if (g) activateGame(g)
    }
  }

  // Quitting requires a deliberate hold
  const {
    holdStart: quitHoldStart,
    startHold: startQuitHold,
    stopHold: stopQuitHold
  } = useCancelOnHold({
    active: idle,
    holdMs: QUIT_HOLD_MS,
    onCancel: quit
  })

  // Hold Esc while idle to quit
  useEffect(() => {
    if (!idle) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      if (!e.repeat) startQuitHold()
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Escape') stopQuitHold()
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [idle, startQuitHold, stopQuitHold])

  // View+R2 hold quits Console Mode
  useGamepadComboHold(
    [BTN_SELECT, BTN_R2],
    (held) => (held ? startQuitHold() : stopQuitHold()),
    idle
  )

  // Read by gamepad.ts to block the Guide/back buttons during launch.
  useEffect(() => {
    if (!launchingGame) return
    document.body.classList.add('console-launching', 'console-ignore-back')
    return () =>
      document.body.classList.remove('console-launching', 'console-ignore-back')
  }, [launchingGame])

  const cycleSort = useCallback(() => {
    focusFromMouseRef.current = false
    setSortMode((current) => {
      const idx = SORT_MODE_ORDER.indexOf(current)
      const next = (idx + 1) % SORT_MODE_ORDER.length
      return SORT_MODE_ORDER[next]
    })
  }, [])

  const toggleInstalledGames = useCallback(() => {
    focusFromMouseRef.current = false
    setFilteringByInstalled((v) => !v)
  }, [])

  useConsoleGamepadHandler((action) => {
    if (!idle) return true

    switch (action) {
      case 'padLeft':
      case 'leftStickLeft':
        if (focusZone === 'topBar') moveTopBar(-1)
        else moveGrid('left')
        return true
      case 'padRight':
      case 'leftStickRight':
        if (focusZone === 'topBar') moveTopBar(1)
        else moveGrid('right')
        return true
      case 'padUp':
      case 'leftStickUp':
        if (focusZone === 'grid') moveGrid('up')
        return true
      case 'padDown':
      case 'leftStickDown':
        if (focusZone === 'topBar') enterGrid()
        else moveGrid('down')
        return true
      case 'mainAction':
      case 'enter':
        if (focusZone === 'topBar') {
          const active = document.activeElement as HTMLButtonElement | null
          if (active && topBarRef.current?.contains(active)) {
            active.click()
          } else {
            topBarRef.current
              ?.querySelector<HTMLButtonElement>('button:not(:disabled)')
              ?.click()
          }
        } else {
          const g = visibleGames[focusedIndex]
          if (g) activateGame(g)
        }
        return true
      case 'back':
      case 'esc':
        if (focusZone === 'topBar') enterGrid()
        return true
      case 'prevPage':
        cycleStore(-1)
        return true
      case 'nextPage':
        cycleStore(1)
        return true
      case 'prevTab':
        toggleInstalledGames()
        return true
      case 'nextTab':
        if (!isGamepadButtonHeld(BTN_SELECT)) cycleSort()
        return true
      case 'rightStickUp':
        scrollerElement?.scrollBy({ top: -120 })
        return true
      case 'rightStickDown':
        scrollerElement?.scrollBy({ top: 120 })
        return true
      default:
        return true
    }
  })

  return (
    <div className={classNames('ConsoleMode', { launching: !!launchingGame })}>
      <div
        className="consoleTopBar"
        ref={topBarRef}
        onKeyDown={onTopBarKeyDown}
        onFocusCapture={() => {
          focusFromMouseRef.current = false
          setFocusZone('topBar')
        }}
      >
        <HeroicIcon className="consoleLogo" />
        <div className="consoleFilters">
          <button
            key={'installedGames'}
            className={classNames('consoleChip', {
              active: filteringByInstalled
            })}
            onClick={() => setFilteringByInstalled(!filteringByInstalled)}
          >
            {t('status.installed', 'Installed')}
          </button>
          <div className="consoleDividerVertical" />
          {storeFilters
            .filter((f) => f.enabled)
            .map((f) => (
              <button
                key={f.key}
                className={classNames('consoleChip', {
                  active: activeStore === f.key
                })}
                onClick={() => setActiveStore(f.key)}
                disabled={!!launchingGame}
              >
                {f.label}
              </button>
            ))}
        </div>
        <div className="consoleTopRight">
          <button
            className="consoleChip"
            onClick={cycleSort}
            aria-label={t('console.sort.label', 'Sort')}
            disabled={!!launchingGame}
          >
            {sortMode === 'last_played'
              ? t('console.sort.last_played', 'Last Played')
              : sortMode === 'alpha_asc'
                ? t('console.sort.alpha_asc', 'A → Z')
                : t('console.sort.alpha_desc', 'Z → A')}
          </button>
          <button
            className="consoleQuitButton"
            onClick={quit}
            disabled={!!launchingGame}
          >
            {t('console.quit', 'Quit console')}
            {gamepadConnected && (
              <span
                className={`consoleButtonGlyphs consoleQuitCombo ${controllerLayout}`}
              >
                <i className="buttonImage select" />
                <i className="buttonImage trigger-r" />
              </span>
            )}
          </button>
          <button
            className="consoleQuitButton danger"
            onClick={() => window.api.quit()}
            disabled={!!launchingGame}
          >
            {t('console.quitApp', 'Quit app')}
          </button>
        </div>
      </div>

      <div className="consoleTitleBar">
        {focusZone === 'grid' && visibleGames[focusedIndex] && (
          <h1 className="consoleFocusTitle">
            {visibleGames[focusedIndex].title}
          </h1>
        )}
      </div>

      <div className="consoleStage">
        {visibleGames.length === 0 ? (
          <div className="consoleEmpty">
            {refreshing
              ? t('console.loading', 'Loading your library…')
              : t(
                  'console.empty',
                  'No installed games to show. Install something first.'
                )}
          </div>
        ) : (
          <div
            className="consoleGridScroller"
            ref={setScrollerElement}
            role="listbox"
            aria-label={t('console.games', 'Installed games')}
            onKeyDown={onGridKeyDown}
          >
            <div
              className="consoleGrid"
              style={{ height: `${rowVirtualizer.getTotalSize()}px` }}
            >
              {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                const rowStart = virtualRow.index * columns
                const rowGames = visibleGames.slice(
                  rowStart,
                  rowStart + columns
                )
                const rowHasFocus = focusedRow === virtualRow.index

                return (
                  <div
                    key={virtualRow.key}
                    className="consoleGridRow"
                    style={{
                      gridTemplateColumns: `repeat(${columns}, var(--console-card-width))`,
                      height: `${virtualRow.size}px`,
                      transform: `translateY(${virtualRow.start}px)`,
                      zIndex: rowHasFocus ? 2 : undefined
                    }}
                  >
                    {rowGames.map((game, colIndex) => {
                      const i = rowStart + colIndex
                      const isFocused =
                        focusZone === 'grid' && i === focusedIndex
                      return (
                        <ConsoleCard
                          key={`${game.runner}-${game.app_name}`}
                          ref={(el) => {
                            if (el) cardRefs.current.set(i, el)
                            else cardRefs.current.delete(i)
                          }}
                          game={game}
                          focused={isFocused}
                          needsUpdate={gameUpdates.includes(game.app_name)}
                          onClick={() => {
                            if (isFocused) activateGame(game)
                            else {
                              focusFromMouseRef.current = false
                              setFocusZone('grid')
                              setFocusedIndex(i)
                            }
                          }}
                          onMouseEnter={() => {
                            if (!idle) return
                            focusFromMouseRef.current = true
                            setFocusZone('grid')
                            setFocusedIndex(i)
                          }}
                          onFocus={() => {
                            setFocusZone('grid')
                            setFocusedIndex(i)
                          }}
                        />
                      )
                    })}
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>

      <div className="consoleFooter">
        {gamepadConnected && !launchingGame && (
          <ControllerHints layout={controllerLayout} />
        )}
        {!launchingGame && controllerBattery && (
          <span
            className={classNames('consoleBattery', {
              charging: controllerBattery.status === 'Charging',
              low:
                controllerBattery.capacity <= 20 &&
                controllerBattery.status !== 'Charging'
            })}
          >
            <Icon
              glyph={
                controllerBattery.status === 'Charging'
                  ? BatteryCharging
                  : controllerBattery.capacity <= 20
                    ? BatteryLow
                    : controllerBattery.capacity <= 60
                      ? BatteryMedium
                      : BatteryFull
              }
              size="sm"
            />
            {controllerBattery.capacity}%
          </span>
        )}
      </div>

      {launchingGame && (
        <LaunchOverlay
          game={launchingGame}
          onDismiss={() => {
            setLaunchingGame(null)
            returnFocusToCard()
          }}
        />
      )}

      {quitHoldStart != null && (
        <div className="consoleLaunchOverlay" role="status" aria-live="polite">
          <div className="consoleLaunchSpinner" />
          <div className="consoleLaunchText">
            {t('console.quitting', 'Quitting console')}
          </div>
          {gamepadConnected && (
            <BackHint
              prefix={t('console.cancel.hintPrefix', 'Hold')}
              suffix={t('console.quitHold.hintSuffix', 'for 3s to quit')}
              buttons={[
                getSelectButtonLabel(controllerLayout),
                getR2ButtonLabel(controllerLayout)
              ]}
              active
            />
          )}
        </div>
      )}

      {installingGame && (
        <InstallOverlay
          game={installingGame}
          onDismiss={() => {
            setInstallingGame(null)
            returnFocusToCard()
          }}
        />
      )}

      {updateNoticeGame && (
        <ConfirmDialog
          title={t('gamepage:box.update.title')}
          message={t('gamepage:box.update.message')}
          gameTitle={updateNoticeGame.title}
          confirmLabel={t('gamepage:box.yes')}
          cancelLabel={t('gamepage:box.no')}
          dismissLabel={t('button.cancel', 'Cancel')}
          onConfirm={handleUpdateFromNotice}
          onCancel={handleLaunchWithoutUpdate}
          onDismiss={dismissUpdateNotice}
          gamepadConnected={gamepadConnected}
          backButtonLabel={backButtonLabel}
          actionButtonLabel={actionButtonLabel}
        />
      )}

      {cancelDownloadGame && (
        <ConfirmDialog
          title={CANCEL_DOWNLOAD_COPY[cancelDownloadGame.kind].title(t)}
          message={CANCEL_DOWNLOAD_COPY[cancelDownloadGame.kind].message(t)}
          gameTitle={cancelDownloadGame.game.title}
          confirmLabel={t('gamepage:box.yes')}
          cancelLabel={t('gamepage:box.no')}
          onConfirm={handleCancelDownload}
          onCancel={dismissCancelDownload}
          gamepadConnected={gamepadConnected}
          backButtonLabel={backButtonLabel}
          actionButtonLabel={actionButtonLabel}
        />
      )}

      {queuedNoticeGame && (
        <ConfirmDialog
          title={t('gamepage:button.queue.remove')}
          message={t(
            'console.removeFromQueue.message',
            'This game is queued for download. Remove it from the queue?'
          )}
          gameTitle={queuedNoticeGame.title}
          confirmLabel={t('gamepage:box.yes')}
          cancelLabel={t('gamepage:box.no')}
          onConfirm={handleRemoveFromQueue}
          onCancel={dismissQueuedNotice}
          gamepadConnected={gamepadConnected}
          backButtonLabel={backButtonLabel}
          actionButtonLabel={actionButtonLabel}
        />
      )}
    </div>
  )
}
