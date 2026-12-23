import './index.css'

import React, {
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useLayoutEffect
} from 'react'

import ArrowDropUp from '@mui/icons-material/ArrowDropUpOutlined'
import { SectionHeader, Tooltip, UpdateComponent } from 'frontend/components/UI'
import { useTranslation } from 'react-i18next'
import Fuse from 'fuse.js'

import ContextProvider from 'frontend/state/ContextProvider'
import {
  finishExtraInfoBatch,
  isExtraInfoBatchActive,
  isExtraInfoBatchCancelled,
  startExtraInfoBatch,
  updateExtraInfoBatchProgress
} from 'frontend/state/ExtraInfoBatchProgress'

import GamesList from './components/GamesList'
import { FavouriteGame, GameInfo, HiddenGame, Runner } from 'common/types'
import ErrorComponent from 'frontend/components/UI/ErrorComponent'
import LibraryHeader from './components/LibraryHeader'
import {
  amazonCategories,
  epicCategories,
  gogCategories,
  sideloadedCategories,
  zoomCategories,
  humbleBundleCategories,
  itchioCategories,
  steamCategories,
  normalizeTitle,
  normalizeDate,
  countGames
} from 'frontend/helpers/library'
import { isGameHidden } from 'frontend/helpers/hiddenGames'
import RecentlyPlayed from './components/RecentlyPlayed'
import LibraryContext from './LibraryContext'
import { matchesItchioFilters } from './itchioFilters'
import { Category, PlatformsFilters, StoresFilters } from 'frontend/types'
import { hasHelp } from 'frontend/hooks/hasHelp'
import EmptyLibraryMessage from './components/EmptyLibrary'
import CategoriesManager from './components/CategoriesManager'
import LibraryTour from './components/LibraryTour'
import AlphabetFilter from './components/AlphabetFilter'
import { openInstallGameModal } from 'frontend/state/InstallGameModal'
import { normalizeStoresFilters } from 'frontend/helpers/storesFilters'

const storage = window.localStorage

// Cached games can lack a title
function sortTitle(game: GameInfo): string {
  const title = game.overrides?.title || game.title || game.app_name || ''
  return title.toUpperCase().replace('THE ', '')
}

type SearchableGame = {
  original: GameInfo
  title: string
  normalizedTitle: string
}

export default React.memo(function Library(): JSX.Element {
  const { t } = useTranslation()

  const {
    libraryStatus,
    refreshing,
    refreshingInTheBackground,
    epic,
    gog,
    amazon,
    zoom,
    itchio,
    steam,
    humbleBundle,
    sideloadedLibrary,
    favouriteGames,
    libraryTopSection,
    platform,
    currentCustomCategories,
    customCategories,
    hiddenGames,
    gameUpdates,
    showDialogModal
  } = useContext(ContextProvider)

  hasHelp(
    'library',
    t('help.title.library', 'Library'),
    <p>{t('help.content.library', 'Shows all owned games.')}</p>
  )

  const [layout, setLayout] = useState(storage.getItem('layout') || 'grid')
  const handleLayout = (layout: string) => {
    storage.setItem('layout', layout)
    setLayout(layout)
  }

  let initialStoresfilters
  const storesFiltersString = storage.getItem('storesFilters')
  if (storesFiltersString) {
    // If we have something stored, use that
    initialStoresfilters = normalizeStoresFilters(
      JSON.parse(storesFiltersString) as Partial<StoresFilters>
    )
  } else {
    // Else, use the old `category` filter
    // TODO: we can remove this eventually after a few releases and just use the code of the if
    const storedCategory = (storage.getItem('category') as Category) || 'all'
    initialStoresfilters = {
      legendary: epicCategories.includes(storedCategory),
      gog: gogCategories.includes(storedCategory),
      nile: amazonCategories.includes(storedCategory),
      sideload: sideloadedCategories.includes(storedCategory),
      zoom: zoomCategories.includes(storedCategory),
      itchio: itchioCategories.includes(storedCategory),
      steam: steamCategories.includes(storedCategory),
      'humble-bundle': humbleBundleCategories.includes(storedCategory)
    }
  }

  const [storesFilters, setStoresFilters_] =
    useState<StoresFilters>(initialStoresfilters)

  const setStoresFilters = (newFilters: StoresFilters) => {
    storage.setItem('storesFilters', JSON.stringify(newFilters))
    setStoresFilters_(newFilters)
  }

  let initialPlatformsfilters
  const plaformsFiltersString = storage.getItem('platformsFilters')
  if (plaformsFiltersString) {
    // If we have something stored, use that
    initialPlatformsfilters = JSON.parse(
      plaformsFiltersString
    ) as PlatformsFilters
  } else {
    // Else, use the old `category` filter
    // TODO: we can remove this eventually after a few releases and just use the code of the if
    const storedCategory = storage.getItem('filterPlatform') || 'all'
    initialPlatformsfilters = {
      win: ['all', 'win'].includes(storedCategory),
      linux: ['all', 'linux'].includes(storedCategory),
      mac: ['all', 'mac'].includes(storedCategory),
      browser: ['all', 'browser'].includes(storedCategory)
    }
  }

  const [platformsFilters, setPlatformsFilters_] = useState<PlatformsFilters>(
    initialPlatformsfilters
  )

  const setPlatformsFilters = (newFilters: PlatformsFilters) => {
    storage.setItem('platformsFilters', JSON.stringify(newFilters))
    setPlatformsFilters_(newFilters)
  }

  const [filterText, setFilterText] = useState('')

  const [showHidden, setShowHidden] = useState(
    JSON.parse(storage.getItem('show_hidden') || 'false')
  )
  const handleShowHidden = (value: boolean) => {
    storage.setItem('show_hidden', JSON.stringify(value))
    setShowHidden(value)
  }

  const [showFavouritesLibrary, setShowFavourites] = useState(
    JSON.parse(storage.getItem('show_favorites') || 'false')
  )
  const handleShowFavourites = (value: boolean) => {
    storage.setItem('show_favorites', JSON.stringify(value))
    setShowFavourites(value)
  }

  const [showInstalledOnly, setShowInstalledOnly] = useState(
    JSON.parse(storage.getItem('show_installed_only') || 'false')
  )
  const handleShowInstalledOnly = (value: boolean) => {
    storage.setItem('show_installed_only', JSON.stringify(value))
    setShowInstalledOnly(value)
  }

  const [showNonAvailable, setShowNonAvailable] = useState(
    JSON.parse(storage.getItem('show_non_available') || 'true')
  )
  const handleShowNonAvailable = (value: boolean) => {
    storage.setItem('show_non_available', JSON.stringify(value))
    setShowNonAvailable(value)
  }

  const [showSupportOfflineOnly, setSupportOfflineOnly] = useState(
    JSON.parse(storage.getItem('show_support_offline_only') || 'false')
  )
  const handleShowSupportOfflineOnly = (value: boolean) => {
    storage.setItem('show_support_offline_only', JSON.stringify(value))
    setSupportOfflineOnly(value)
  }

  const [showThirdPartyManagedOnly, setShowThirdPartyManagedOnly] = useState(
    JSON.parse(storage.getItem('show_third_party_managed_only') || 'false')
  )
  const handleShowThirdPartyOnly = (value: boolean) => {
    storage.setItem('show_third_party_managed_only', JSON.stringify(value))
    setShowThirdPartyManagedOnly(value)
  }

  const [showUpdatesOnly, setShowUpdatesOnly] = useState(
    JSON.parse(storage.getItem('show_updates_only') || 'false')
  )
  const handleShowUpdatesOnly = (value: boolean) => {
    storage.setItem('show_updates_only', JSON.stringify(value))
    setShowUpdatesOnly(value)
  }

  // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
  const [showSteamOwnedOnly, setShowSteamOwnedOnly] = useState(
    JSON.parse(storage.getItem('show_steam_owned_only') || 'false')
  )
  const handleShowSteamOwnedOnly = (value: boolean) => {
    storage.setItem('show_steam_owned_only', JSON.stringify(value))
    setShowSteamOwnedOnly(value)
  }

  // Provenance of itch.io games: free, bundle and software games are owned
  // like any other, so these narrow the list instead of adding a store.
  // Bundle and software games are hidden unless their filter is on, so
  // libraries with large bundles are not flooded by them.
  const [showFreeOnly, setShowFreeOnly] = useState(
    JSON.parse(storage.getItem('show_free_only') || 'false')
  )
  const handleShowFreeOnly = (value: boolean) => {
    storage.setItem('show_free_only', JSON.stringify(value))
    setShowFreeOnly(value)
  }

  const [showBundlesOnly, setShowBundlesOnly] = useState(
    JSON.parse(storage.getItem('show_bundles_only') || 'false')
  )
  const handleShowBundlesOnly = (value: boolean) => {
    storage.setItem('show_bundles_only', JSON.stringify(value))
    setShowBundlesOnly(value)
  }

  const [showItchioSoftwareOnly, setShowItchioSoftwareOnly] = useState(
    JSON.parse(storage.getItem('show_itchio_software_only') || 'false')
  )
  const handleShowItchioSoftwareOnly = (value: boolean) => {
    storage.setItem('show_itchio_software_only', JSON.stringify(value))
    setShowItchioSoftwareOnly(value)
  }

  const [showCategories, setShowCategories] = useState(false)

  const [showAlphabetFilter, setShowAlphabetFilter] = useState(
    JSON.parse(storage.getItem('showAlphabetFilter') || 'true')
  )
  const handleToggleAlphabetFilter = () => {
    const newValue = !showAlphabetFilter
    storage.setItem('showAlphabetFilter', JSON.stringify(newValue))
    setShowAlphabetFilter(newValue)
  }
  const [alphabetFilterLetter, setAlphabetFilterLetter] = useState<
    string | null
  >(null)

  const [sortDescending, setSortDescending] = useState(
    JSON.parse(storage?.getItem('sortDescending') || 'false')
  )
  function handleSortDescending(value: boolean) {
    storage.setItem('sortDescending', JSON.stringify(value))
    setSortDescending(value)
  }

  const [sortInstalled, setSortInstalled] = useState(
    JSON.parse(storage?.getItem('sortInstalled') || 'true')
  )
  function handleSortInstalled(value: boolean) {
    storage.setItem('sortInstalled', JSON.stringify(value))
    setSortInstalled(value)
  }
  const [sortBy, setSortBy_] = useState<'title' | 'releaseDate'>(
    (storage?.getItem('sortBy') as 'title' | 'releaseDate') || 'title'
  )
  function handleSortBy(value: 'title' | 'releaseDate') {
    storage.setItem('sortBy', value)
    setSortBy_(value)
  }
  const batchStartPending = useRef(false)

  const backToTopElement = useRef(null)

  //Remember scroll position
  useLayoutEffect(() => {
    const scrollPosition = parseInt(storage?.getItem('scrollPosition') || '0')

    const storeScrollPosition = () => {
      storage?.setItem(
        'scrollPosition',
        document.body.scrollTop.toString() || '0'
      )
    }

    document.body.addEventListener('scroll', storeScrollPosition)
    document.body.scrollTo(0, scrollPosition || 0)

    return () => {
      document.body.removeEventListener('scroll', storeScrollPosition)
    }
  }, [])

  // bind back to top button
  useEffect(() => {
    const btn = document.getElementById('backToTopBtn')
    const topSpan = document.getElementById('top')

    const scrollCallback = () => {
      if (btn && topSpan) {
        btn.style.visibility =
          document.body.scrollTop > 450 ? 'visible' : 'hidden'
      }
    }

    document.body.addEventListener('scroll', scrollCallback)
    return () => document.body.removeEventListener('scroll', scrollCallback)
  }, [])

  const backToTop = () => {
    const anchor = document.getElementById('top')
    if (anchor) {
      anchor.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }

  function handleModal(
    appName: string,
    runner: Runner,
    gameInfo: GameInfo | null
  ) {
    openInstallGameModal({ appName, runner, gameInfo })
  }

  const handleDownloadAllExtraInfo = async () => {
    if (isExtraInfoBatchActive() || batchStartPending.current) return
    batchStartPending.current = true
    let started = false

    try {
      const games = makeLibrary()
      if (games.length === 0) return

      const confirmed = await new Promise<boolean>((resolve) => {
        let settled = false
        const settle = (value: boolean) => {
          if (settled) return
          settled = true
          resolve(value)
        }

        showDialogModal({
          showDialog: true,
          title: t('library.downloadAllExtraInfo', 'Download All Extra Info'),
          message: t(
            'library.downloadAllExtraInfoConfirm',
            'This will download extra information for all games in your library. This might take a while depending on your internet connection and library size. Do you want to continue?'
          ),
          onClose: () => {
            showDialogModal({ showDialog: false })
            // Buttons call onClose before their own handler, so let the button
            // choice win before treating this as a dismissal.
            Promise.resolve().then(() => settle(false))
          },
          buttons: [
            { text: t('box.yes'), onClick: () => settle(true) },
            { text: t('box.no'), onClick: () => settle(false) }
          ]
        })
      })

      if (!confirmed) return

      startExtraInfoBatch(games.length)
      started = true

      for (let i = 0; i < games.length; i++) {
        if (isExtraInfoBatchCancelled()) break

        const game = games[i]
        updateExtraInfoBatchProgress(i, game.title)
        try {
          await window.api.getWikiGameInfo(
            game.title,
            game.app_name,
            game.runner
          )
        } catch (error) {
          console.error(`Failed to get extra info for ${game.title}:`, error)
        }
      }
    } finally {
      batchStartPending.current = false
      if (started) finishExtraInfoBatch()
    }
  }

  // cache list of games being installed
  const installing = useMemo(
    () =>
      libraryStatus
        .filter((st) => st.status === 'installing')
        .map((st) => st.appName),
    [libraryStatus]
  )

  const filterByPlatform = (library: GameInfo[]) => {
    if (!library) {
      return []
    }

    // check which platforms are turned on if valid for current platform
    let displayedPlatforms: string[] = []
    if (platformsFilters['win']) {
      displayedPlatforms.push('win')
    }
    if (platformsFilters['mac'] && platform === 'darwin') {
      displayedPlatforms.push('mac')
    }
    if (platformsFilters['linux'] && platform === 'linux') {
      displayedPlatforms.push('linux')
    }
    if (platformsFilters['browser']) {
      displayedPlatforms.push('browser')
    }

    // if all are turned off, display all instead
    if (!displayedPlatforms.length) {
      displayedPlatforms = Object.keys(platformsFilters)
    }

    // add platform variants to check with game info
    if (displayedPlatforms.includes('win')) {
      displayedPlatforms.push('windows')
    }
    if (displayedPlatforms.includes('mac')) {
      displayedPlatforms.push('osx', 'Mac')
    }

    return library.filter((game) => {
      let gamePlatforms: string[] = []

      if (game?.is_installed) {
        gamePlatforms = [game?.install?.platform?.toLowerCase() || 'windows']
      } else {
        if (game.is_linux_native && platform === 'linux') {
          gamePlatforms.push('linux')
        }
        if (game.is_mac_native && platform === 'darwin') {
          gamePlatforms.push('mac')
        }
        gamePlatforms.push('windows')
      }
      return gamePlatforms.some((plat) => displayedPlatforms.includes(plat))
    })
  }

  // top section
  const showRecentGames = libraryTopSection.startsWith('recently_played')

  const favouriteGamesList = useMemo(() => {
    if (showHidden) {
      return favouriteGames.list
    }

    const hiddenAppNames = hiddenGames.list.map(
      (hidden: HiddenGame) => hidden.appName
    )

    return favouriteGames.list.filter(
      (game) => !hiddenAppNames.includes(game.appName)
    )
  }, [favouriteGames, showHidden, hiddenGames])

  const showFavourites =
    libraryTopSection === 'favourites' && !!favouriteGamesList.length

  const favourites = useMemo(() => {
    const tempArray: GameInfo[] = []
    if (showFavourites || showFavouritesLibrary) {
      const favouriteAppNames = favouriteGamesList.map(
        (favourite: FavouriteGame) => favourite.appName
      )
      epic.library.forEach((game) => {
        if (favouriteAppNames.includes(game.app_name)) tempArray.push(game)
      })
      gog.library.forEach((game) => {
        if (favouriteAppNames.includes(game.app_name)) tempArray.push(game)
      })
      sideloadedLibrary.forEach((game) => {
        if (favouriteAppNames.includes(game.app_name)) tempArray.push(game)
      })
      amazon.library.forEach((game) => {
        if (favouriteAppNames.includes(game.app_name)) tempArray.push(game)
      })
      zoom.library.forEach((game) => {
        if (favouriteAppNames.includes(game.app_name)) tempArray.push(game)
      })
      itchio.library.forEach((game) => {
        if (favouriteAppNames.includes(game.app_name)) tempArray.push(game)
      })
      steam.library.forEach((game) => {
        if (favouriteAppNames.includes(game.app_name)) tempArray.push(game)
      })
      humbleBundle.library.forEach((game) => {
        if (favouriteAppNames.includes(game.app_name)) tempArray.push(game)
      })
    }
    return tempArray.sort((a, b) => {
      const gameA = sortTitle(a)
      const gameB = sortTitle(b)
      return gameA.localeCompare(gameB)
    })
  }, [
    showFavourites,
    showFavouritesLibrary,
    favouriteGamesList,
    epic,
    gog,
    amazon,
    sideloadedLibrary,
    zoom,
    itchio,
    steam,
    humbleBundle
  ])

  const favouritesIds = useMemo(() => {
    return favourites.map((game) => `${game.app_name}_${game.runner}`)
  }, [favourites])

  const makeLibrary = () => {
    let displayedStores: string[] = []
    if (storesFilters['gog'] && gog.username) {
      displayedStores.push('gog')
    }
    if (storesFilters['legendary'] && epic.username) {
      displayedStores.push('legendary')
    }
    if (storesFilters['nile'] && (amazon.user_id || amazon.username)) {
      displayedStores.push('nile')
    }
    if (storesFilters['humble-bundle'] && humbleBundle.email) {
      displayedStores.push('humble-bundle')
    }
    if (storesFilters['sideload']) {
      displayedStores.push('sideload')
    }
    if (storesFilters['zoom'] && zoom.username) {
      displayedStores.push('zoom')
    }
    if (storesFilters['itchio'] && itchio.username) {
      displayedStores.push('itchio')
    }
    if (storesFilters['steam'] && steam.enabled) {
      displayedStores.push('steam')
    }

    if (!displayedStores.length) {
      displayedStores = Object.keys(storesFilters)
    }

    const showEpic = epic.username && displayedStores.includes('legendary')
    const showGog = gog.username && displayedStores.includes('gog')
    const showAmazon =
      (amazon.user_id || amazon.username) && displayedStores.includes('nile')
    const showHumbleBundle =
      humbleBundle.email && displayedStores.includes('humble-bundle')
    const showSideloaded = displayedStores.includes('sideload')
    const showZoom = zoom.username && displayedStores.includes('zoom')
    const showItchio = itchio.username && displayedStores.includes('itchio')
    const showSteam = steam.enabled && displayedStores.includes('steam')

    const epicLibrary = showEpic ? epic.library : []
    const gogLibrary = showGog ? gog.library : []
    const sideloadedApps = showSideloaded ? sideloadedLibrary : []
    const amazonLibrary = showAmazon ? amazon.library : []
    const zoomLibrary = showZoom ? zoom.library : []
    const itchioLibrary = showItchio ? itchio.library : []
    const steamLibrary = showSteam ? steam.library : []
    const humbleBundleLibrary = showHumbleBundle ? humbleBundle.library : []

    return [
      ...sideloadedApps,
      ...epicLibrary,
      ...gogLibrary,
      ...amazonLibrary,
      ...zoomLibrary,
      ...itchioLibrary,
      ...steamLibrary,
      ...humbleBundleLibrary
    ]
  }

  const gamesForAlphabetFilter = useMemo(() => {
    let library: Array<GameInfo> = makeLibrary()

    if (showFavouritesLibrary) {
      library = library.filter((game) =>
        favouritesIds.includes(`${game.app_name}_${game.runner}`)
      )
    } else {
      library = library.filter((game) => !game.install.is_dlc)

      if (currentCustomCategories && currentCustomCategories.length > 0) {
        const gamesInSelectedCategories = new Set<string>()
        const categorizedGames = new Set(
          Object.values(customCategories.list).flat()
        )

        // loop through selected categories and add all games in all those categories
        currentCustomCategories.forEach((category) => {
          if (category === 'preset_uncategorized') {
            // in the case of the special "uncategorized" category, we read all
            // the categorized games and add the others to the list to show
            library.forEach((game) => {
              const gameId = `${game.app_name}_${game.runner}`
              if (!categorizedGames.has(gameId)) {
                gamesInSelectedCategories.add(gameId)
              }
            })
          } else {
            const gamesInCustomCategory = customCategories.list[category]

            if (gamesInCustomCategory) {
              gamesInCustomCategory.forEach((game) => {
                gamesInSelectedCategories.add(game)
              })
            }
          }
        })

        library = library.filter((game) =>
          gamesInSelectedCategories.has(`${game.app_name}_${game.runner}`)
        )
      }

      if (showSupportOfflineOnly) {
        library = library.filter((game) => game.canRunOffline)
      }

      if (showThirdPartyManagedOnly) {
        library = library.filter((game) => !!game.thirdPartyManagedApp)
      }

      if (showUpdatesOnly) {
        library = library.filter((game) => gameUpdates.includes(game.app_name))
      }

      if (showSteamOwnedOnly) {
        // Only hides Steam family-shared games; games from other stores (and
        // owned Steam games) are left untouched.
        library = library.filter((game) => !game.isFamilyShare)
      }

      if (showFreeOnly && itchio.username) {
        library = library.filter((game) => game.itchio_status === 'free')
      }

      if (itchio.username) {
        library = library.filter((game) =>
          matchesItchioFilters(game, showBundlesOnly, showItchioSoftwareOnly)
        )
      }

      if (!showNonAvailable) {
        const nonAvailbleGames = storage.getItem('nonAvailableGames') || '[]'
        const nonAvailbleGamesArray = JSON.parse(nonAvailbleGames)
        library = library.filter(
          (game) => !nonAvailbleGamesArray.includes(game.app_name)
        )
      }

      if (showInstalledOnly) {
        library = library.filter((game) => game.is_installed)
      }

      if (!showNonAvailable) {
        const nonAvailbleGames = storage.getItem('nonAvailableGames') || '[]'
        const nonAvailbleGamesArray = JSON.parse(nonAvailbleGames)
        library = library.filter(
          (game) => !nonAvailbleGamesArray.includes(game.app_name)
        )
      }
    }

    // filter
    try {
      const filteredLibrary = filterByPlatform(library)
      const searchableLibrary: SearchableGame[] = filteredLibrary.map(
        (game) => {
          const title = game.overrides?.title || game.title
          return {
            original: game,
            title,
            normalizedTitle: normalizeTitle(title)
          }
        }
      )

      const options = {
        minMatchCharLength: 1,
        threshold: 0.4,
        useExtendedSearch: true,
        keys: ['title', 'normalizedTitle']
      }
      const fuse = new Fuse(searchableLibrary, options)

      if (filterText) {
        const fuzzySearch = fuse
          .search(filterText)
          .map((result) => result.item.original)
        library = fuzzySearch
      } else {
        library = filteredLibrary
      }
    } catch (error) {
      console.log(error)
    }

    // hide hidden
    if (!showHidden) {
      library = library.filter(
        (game) => !!game && !isGameHidden(game, hiddenGames)
      )
    }

    return library
  }, [
    storesFilters,
    platformsFilters,
    epic.library,
    gog.library,
    amazon.library,
    zoom.library,
    itchio.library,
    itchio.username,
    steam.library,
    steam.enabled,
    humbleBundle.library,
    sideloadedLibrary,
    platform,
    filterText,
    showHidden,
    hiddenGames,
    showFavouritesLibrary,
    favouritesIds,
    currentCustomCategories,
    customCategories,
    showInstalledOnly,
    showNonAvailable,
    showSupportOfflineOnly,
    showThirdPartyManagedOnly,
    showUpdatesOnly,
    showSteamOwnedOnly,
    showFreeOnly,
    showBundlesOnly,
    showItchioSoftwareOnly,
    gameUpdates
  ])

  // select library
  const libraryToShow = useMemo(() => {
    let library = [...gamesForAlphabetFilter]

    // Alphabetical filter
    if (alphabetFilterLetter) {
      library = library.filter((game) => {
        const title = game.overrides?.title || game.title
        if (!title) return false

        const processedTitle = title.replace(/^the\s/i, '')
        const firstCharMatch = processedTitle.match(/[a-zA-Z0-9]/)
        if (!firstCharMatch) return false
        const firstChar = firstCharMatch[0].toUpperCase()

        if (alphabetFilterLetter === '#') {
          return /[0-9]/.test(firstChar)
        } else {
          return firstChar === alphabetFilterLetter
        }
      })
    }

    // sort
    library = library.sort((a, b) => {
      if (sortBy === 'releaseDate') {
        const dateA = normalizeDate(a.extra?.releaseDate)
        const dateB = normalizeDate(b.extra?.releaseDate)

        if (dateA === dateB) {
          const gameA = sortTitle(a)
          const gameB = sortTitle(b)
          return sortDescending
            ? -gameA.localeCompare(gameB)
            : gameA.localeCompare(gameB)
        }

        if (!dateA) return 1
        if (!dateB) return -1

        return sortDescending
          ? -dateA.localeCompare(dateB)
          : dateA.localeCompare(dateB)
      }

      const gameA = sortTitle(a)
      const gameB = sortTitle(b)
      return sortDescending
        ? -gameA.localeCompare(gameB)
        : gameA.localeCompare(gameB)
    })
    const installed = library.filter((game) => game?.is_installed)
    const notInstalled = library.filter(
      (game) => !game?.is_installed && !installing.includes(game?.app_name)
    )
    const installingGames = library.filter(
      (g) => !g.is_installed && installing.includes(g.app_name)
    )

    library = sortInstalled
      ? [...installed, ...installingGames, ...notInstalled]
      : library

    return [...library]
  }, [
    gamesForAlphabetFilter,
    alphabetFilterLetter,
    sortDescending,
    sortInstalled,
    installing,
    sortBy
  ])

  if (!epic && !gog && !amazon && !zoom) {
    return (
      <ErrorComponent
        message={t(
          'generic.error.component',
          'No Games found - Try to logout and login again or one of the options bellow'
        )}
      />
    )
  }

  return (
    <LibraryContext.Provider
      value={{
        storesFilters,
        platformsFilters,
        layout,
        showHidden,
        showFavourites: showFavouritesLibrary,
        showInstalledOnly,
        showNonAvailable,
        filterText,
        setStoresFilters,
        handleLayout: handleLayout,
        setPlatformsFilters,
        handleSearch: setFilterText,
        setShowHidden: handleShowHidden,
        setShowFavourites: handleShowFavourites,
        setShowInstalledOnly: handleShowInstalledOnly,
        setShowNonAvailable: handleShowNonAvailable,
        setSortDescending: handleSortDescending,
        setSortInstalled: handleSortInstalled,
        showSupportOfflineOnly,
        setShowSupportOfflineOnly: handleShowSupportOfflineOnly,
        showThirdPartyManagedOnly,
        setShowThirdPartyManagedOnly: handleShowThirdPartyOnly,
        showUpdatesOnly,
        setShowUpdatesOnly: handleShowUpdatesOnly,
        showSteamOwnedOnly,
        setShowSteamOwnedOnly: handleShowSteamOwnedOnly,
        showFreeOnly,
        setShowFreeOnly: handleShowFreeOnly,
        showBundlesOnly,
        setShowBundlesOnly: handleShowBundlesOnly,
        showItchioSoftwareOnly,
        setShowItchioSoftwareOnly: handleShowItchioSoftwareOnly,
        sortDescending,
        sortInstalled,
        handleAddGameButtonClick: () => handleModal('', 'sideload', null),
        handleDownloadAllExtraInfo,
        setShowCategories,
        showAlphabetFilter: showAlphabetFilter,
        onToggleAlphabetFilter: handleToggleAlphabetFilter,
        gamesForAlphabetFilter,
        alphabetFilterLetter,
        setAlphabetFilterLetter,
        sortBy,
        setSortBy: handleSortBy
      }}
    >
      <LibraryTour />

      <div className="listing">
        <span id="top" />
        <div className="libraryStickyTop">
          <LibraryHeader />

          {showAlphabetFilter && <AlphabetFilter />}
        </div>

        {showRecentGames && (
          <RecentlyPlayed
            handleModal={handleModal}
            onlyInstalled={libraryTopSection.endsWith('installed')}
            showHidden={showHidden}
          />
        )}

        {showFavourites && !showFavouritesLibrary && (
          <>
            <SectionHeader
              className="librarySectionHeader"
              title={t('favourites', 'Favourites')}
              subtitle={t('library.gamesCount', {
                count: countGames(favourites),
                defaultValue_one: '{{count}} game',
                defaultValue_other: '{{count}} games'
              })}
            />
            <GamesList
              library={favourites}
              handleGameCardClick={handleModal}
              isFavourite
              isFirstLane
            />
          </>
        )}

        {refreshing && !refreshingInTheBackground && <UpdateComponent />}

        {(!refreshing || refreshingInTheBackground) && (
          <SectionHeader
            className="librarySectionHeader"
            title={
              showFavourites
                ? t('favourites', 'Favourites')
                : t('title.allGames', 'All games')
            }
            subtitle={t('library.gamesCount', {
              count: countGames(libraryToShow),
              defaultValue_one: '{{count}} game',
              defaultValue_other: '{{count}} games'
            })}
          />
        )}

        {libraryToShow.length === 0 &&
          (!refreshing || refreshingInTheBackground) && <EmptyLibraryMessage />}

        {libraryToShow.length > 0 &&
          (!refreshing || refreshingInTheBackground) && (
            <GamesList
              library={libraryToShow}
              layout={layout}
              handleGameCardClick={handleModal}
            />
          )}
      </div>

      <Tooltip content={t('library.backToTop', 'Back to top')} asChild>
        <button
          id="backToTopBtn"
          type="button"
          aria-label={t('library.backToTop', 'Back to top')}
          onClick={backToTop}
          ref={backToTopElement}
        >
          <ArrowDropUp id="backToTopArrow" className="material-icons" />
        </button>
      </Tooltip>

      {showCategories && <CategoriesManager />}
    </LibraryContext.Provider>
  )
})
