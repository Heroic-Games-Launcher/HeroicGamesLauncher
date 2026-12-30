import './index.scss'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, LoaderCircle, Search, X } from 'lucide-react'
import Icon from 'frontend/components/UI/Icon'
import CachedImage from 'frontend/components/UI/CachedImage'
import TextInputWithIconField from 'frontend/components/UI/TextInputWithIconField'
import { SGDBGame, SGDBGrid } from 'common/types'
import { Button } from 'frontend/components/UI'

interface Props {
  initialTitle: string
  onSelect: (url: string) => void
  onClose: () => void
  mode?: 'grids' | 'heroes'
  dimensions?: string[]
  styles?: string[]
}

const DEFAULT_GRID_DIMENSIONS = ['600x900', '342x482', '660x930']
const DEFAULT_GRID_STYLES = ['material', 'alternate', 'blurred']

export default function SteamGridDBPicker({
  initialTitle,
  onSelect,
  onClose,
  mode = 'grids',
  dimensions,
  styles
}: Props) {
  const { t } = useTranslation()
  const [query, setQuery] = useState(initialTitle)
  const [games, setGames] = useState<SGDBGame[]>([])
  const [grids, setGrids] = useState<SGDBGrid[]>([])
  const [loading, setLoading] = useState(false)
  const [selectedGameId, setSelectedGameId] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const hasMountedRef = useRef(false)

  const handleSelectGame = useCallback(
    async (gameId: number) => {
      setSelectedGameId(gameId)
      setLoading(true)
      setError(null)
      setGrids([])
      try {
        const fetcher =
          mode === 'heroes'
            ? window.api.steamgriddb.getHeroes
            : window.api.steamgriddb.getGrids
        const fetchDims =
          dimensions ?? (mode === 'heroes' ? [] : DEFAULT_GRID_DIMENSIONS)
        const fetchStyles =
          styles ?? (mode === 'heroes' ? [] : DEFAULT_GRID_STYLES)
        const results = await fetcher({
          gameId,
          styles: fetchStyles,
          dimensions: fetchDims
        })
        setGrids(results)
        if (results.length === 0) {
          setError(
            t('steamgriddb.error.no-grids', 'No covers found for this game.')
          )
        }
      } catch (err) {
        setError(t('steamgriddb.error.grids', 'Failed to fetch grids'))
        console.error(err)
      } finally {
        setLoading(false)
      }
    },
    [t, mode, dimensions, styles]
  )

  const searchGames = useCallback(
    async (searchQuery: string) => {
      if (!searchQuery) return
      setLoading(true)
      setError(null)
      setGrids([])
      setGames([])
      setSelectedGameId(null)
      try {
        const results = await window.api.steamgriddb.searchGame(searchQuery)
        setGames(results)
        if (results.length === 1) {
          void handleSelectGame(results[0].id)
        } else if (results.length === 0) {
          setError(t('steamgriddb.error.no-games', 'No games found.'))
        }
      } catch (err) {
        setError(
          t(
            'steamgriddb.error.search',
            'Failed to search for games, please check your SteamGridDB API key and try again'
          )
        )
        console.error(err)
      } finally {
        setLoading(false)
      }
    },
    [t, handleSelectGame]
  )

  const goBack = () => {
    setSelectedGameId(null)
    setGrids([])
    setError(null)
  }

  useEffect(() => {
    if (initialTitle) {
      void searchGames(initialTitle)
    }
  }, [initialTitle, searchGames])

  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true
      return
    }
    if (selectedGameId) {
      closeButtonRef.current?.focus()
    } else {
      document.getElementById('steamgriddb-search')?.focus()
    }
  }, [selectedGameId])

  return (
    <div className={`SteamGridDBPicker SteamGridDBPicker--${mode}`}>
      <div className="SteamGridDBPicker__header">
        <div className="SteamGridDBPicker__title-group">
          {selectedGameId && (
            <Button variant="primary" className="is-ghost" onClick={goBack}>
              <Icon glyph={ArrowLeft} size="md" />
            </Button>
          )}
          <h3>{t('steamgriddb.picker.title', 'SteamGridDB covers')}</h3>
        </div>
        <Button
          ref={closeButtonRef}
          variant="primary"
          className="is-ghost SteamGridDBPicker__close"
          aria-label={t('button.close', 'Close')}
          onClick={onClose}
        >
          <Icon glyph={X} size="md" />
        </Button>
      </div>

      {!selectedGameId && (
        <TextInputWithIconField
          htmlId="steamgriddb-search"
          label={t('steamgriddb.picker.search', 'Search game')}
          value={query}
          onChange={setQuery}
          icon={<Icon glyph={Search} size="sm" />}
          onIconClick={() => void searchGames(query)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              void searchGames(query)
            }
          }}
        />
      )}

      {loading && (
        <div className="SteamGridDBPicker__loading">
          <Icon glyph={LoaderCircle} size="xl" className="lucide-spin" />
        </div>
      )}

      {error && <div className="SteamGridDBPicker__error">{error}</div>}

      {!loading && games.length > 1 && !selectedGameId && (
        <div className="SteamGridDBPicker__games">
          <h4>{t('steamgriddb.picker.select-game', 'Select a game:')}</h4>
          <ul>
            {games.map((game) => (
              <li
                key={game.id}
                role="button"
                tabIndex={0}
                onClick={() => void handleSelectGame(game.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    void handleSelectGame(game.id)
                  }
                }}
              >
                {game.name}
              </li>
            ))}
          </ul>
        </div>
      )}

      {!loading && grids.length > 0 && (
        <div className="SteamGridDBPicker__grids">
          {grids.map((grid) => (
            <div
              key={grid.id}
              className="SteamGridDBPicker__grid-item"
              role="button"
              tabIndex={0}
              onClick={() => onSelect(grid.url)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  onSelect(grid.url)
                }
              }}
            >
              <CachedImage src={grid.thumb} />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
