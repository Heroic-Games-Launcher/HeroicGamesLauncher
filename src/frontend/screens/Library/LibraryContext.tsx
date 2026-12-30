import React from 'react'

import { GameInfo } from 'common/types'
import { LibraryContextType } from 'frontend/types'
import { defaultStoresFilters } from 'frontend/helpers/storesFilters'

const initialContext: LibraryContextType = {
  storesFilters: { ...defaultStoresFilters },
  platformsFilters: { win: true, linux: true, mac: true, browser: true },
  filterText: '',
  setStoresFilters: () => null,
  handleLayout: () => null,
  handleAddGameButtonClick: () => null,
  setPlatformsFilters: () => null,
  handleSearch: () => null,
  layout: 'grid',
  showHidden: false,
  setShowHidden: () => null,
  showFavourites: false,
  setShowFavourites: () => null,
  showNonAvailable: true,
  setShowNonAvailable: () => null,
  showInstalledOnly: false,
  setShowInstalledOnly: () => null,
  sortDescending: true,
  setSortDescending: () => null,
  sortInstalled: true,
  setSortInstalled: () => null,
  showSupportOfflineOnly: false,
  setShowSupportOfflineOnly: () => null,
  showThirdPartyManagedOnly: false,
  setShowThirdPartyManagedOnly: () => null,
  showFreeOnly: false,
  setShowFreeOnly: () => null,
  showBundlesOnly: false,
  setShowBundlesOnly: () => null,
  showItchioSoftwareOnly: false,
  setShowItchioSoftwareOnly: () => null,
  showUpdatesOnly: false,
  setShowUpdatesOnly: () => null,
  handleDownloadAllExtraInfo: () => null,
  showSteamOwnedOnly: false,
  setShowSteamOwnedOnly: () => null,
  setShowCategories: () => null,
  showAlphabetFilter: false,
  onToggleAlphabetFilter: () => null,
  alphabetFilterLetter: null,
  setAlphabetFilterLetter: () => null,
  gamesForAlphabetFilter: [] as GameInfo[],
  sortBy: 'title',
  setSortBy: () => null
}

export default React.createContext(initialContext)
