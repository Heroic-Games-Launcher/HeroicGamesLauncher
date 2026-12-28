import { useContext, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import ContextProvider from 'frontend/state/ContextProvider'
import { GameInfo, Runner } from 'common/types'
import SearchBar from '../SearchBar'
import { useTranslation } from 'react-i18next'
import LibraryContext from 'frontend/screens/Library/LibraryContext'
import { normalizeTitle } from 'frontend/helpers/library'

function fixFilter(text: string) {
  const regex = new RegExp(/([?\\|*|+|(|)|[|]|])+/, 'g')
  return text.replaceAll(regex, '')
}

const RUNNER_TO_STORE: Partial<Record<Runner, string>> = {
  legendary: 'Epic',
  gog: 'GOG',
  nile: 'Amazon',
  zoom: 'Zoom',
  itchio: 'itch.io',
  steam: 'Steam',
  'humble-bundle': 'Humble Bundle'
}

export default function LibrarySearchBar() {
  const {
    epic,
    gog,
    sideloadedLibrary,
    amazon,
    zoom,
    itchio,
    steam,
    humbleBundle
  } = useContext(ContextProvider)
  const { handleSearch, filterText } = useContext(LibraryContext)
  const navigate = useNavigate()
  const { t } = useTranslation()

  const normalizedFilterText = useMemo(
    () => normalizeTitle(fixFilter(filterText)),
    [filterText]
  )

  const list = useMemo(() => {
    return [
      ...(epic.library ?? []),
      ...(gog.library ?? []),
      ...(sideloadedLibrary ?? []),
      ...(amazon.library ?? []),
      ...(zoom.library ?? []),
      ...(itchio.library ?? []),
      ...(steam.library ?? []),
      ...(humbleBundle.library ?? [])
    ]
      .filter(Boolean)
      .filter((el) => {
        return (
          !filterText ||
          (!el.install.is_dlc &&
            normalizeTitle(el.title).includes(normalizedFilterText))
        )
      })
      .sort((g1, g2) => (g1.title < g2.title ? -1 : 1))
  }, [
    amazon.library,
    epic.library,
    gog.library,
    sideloadedLibrary,
    zoom.library,
    itchio.library,
    steam.library,
    humbleBundle.library,
    normalizedFilterText
  ])

  const handleClick = (game: GameInfo) => {
    handleSearch('')
    navigate(`/gamepage/${game.runner}/${game.app_name}`, {
      state: { gameInfo: game }
    })
  }

  const suggestions = list.slice(0, 8).map((game) => {
    const select = () => handleClick(game)
    return (
      <li
        role="option"
        aria-selected={false}
        tabIndex={0}
        onClick={select}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            select()
          }
        }}
        key={game.app_name}
      >
        {game.overrides?.title || game.title}{' '}
        <span>({RUNNER_TO_STORE[game.runner] || game.runner})</span>
      </li>
    )
  })

  const onInputChanged = (text: string) => {
    handleSearch(text)
  }

  return (
    <div data-tour="library-search">
      <SearchBar
        suggestionsListItems={suggestions}
        onInputChanged={onInputChanged}
        value={filterText}
        placeholder={t('search', 'Search for games')}
      />
    </div>
  )
}
