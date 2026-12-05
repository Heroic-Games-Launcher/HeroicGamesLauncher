import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { MenuItem } from '@mui/material'
import { Eye, RefreshCw } from 'lucide-react'
import {
  BackButton,
  Button,
  Chip,
  FilterSection,
  Icon,
  UpdateComponent
} from 'frontend/components/UI'
import SearchBar from 'frontend/components/UI/SearchBar'
import SelectField from 'frontend/components/UI/SelectField'
import SegmentedControl from 'frontend/components/UI/SegmentedControl'
import type { GameInfo } from 'common/types'
import type {
  SteamWorkshopAction,
  SteamWorkshopItem,
  SteamWorkshopSort,
  SteamWorkshopTagGroup
} from 'common/types/steam'
import DiscountPagination from 'frontend/screens/Discounts/components/DiscountPagination'
import { PAGE_SIZE_OPTIONS } from 'frontend/screens/Discounts/helpers'
import WorkshopCard from './components/WorkshopCard'
import useWorkshopStatus from './useWorkshopStatus'
import 'frontend/screens/Discounts/index.scss'
import 'frontend/screens/Discounts/components/DiscountFilters/index.scss'
import './index.scss'

type WorkshopTab = 'browse' | 'installed' | 'favourites'
// Sorting for the local lists
type ListSort = 'updated' | 'created' | 'title'

const LIST_SORTERS: Record<
  ListSort,
  (a: SteamWorkshopItem, b: SteamWorkshopItem) => number
> = {
  updated: (a, b) => b.timeUpdated - a.timeUpdated,
  created: (a, b) => (b.timeCreated ?? 0) - (a.timeCreated ?? 0),
  title: (a, b) => a.title.localeCompare(b.title)
}

const DEFAULT_PAGE_SIZE = 50
const SEARCH_DEBOUNCE_MS = 400

/** View state kept across store-page visits. */
interface StoredView {
  tab: WorkshopTab
  searchInput: string
  sortBy: SteamWorkshopSort
  pageSize: number
  updatesOnly: boolean
  showMature: boolean
  tags: string[]
  listSort: ListSort
  cursors: string[]
  page: number
}

const viewKey = (appName: string) => `workshop-view-${appName}`

function loadView(appName: string): Partial<StoredView> {
  try {
    const raw = sessionStorage.getItem(viewKey(appName))
    return raw ? (JSON.parse(raw) as Partial<StoredView>) : {}
  } catch {
    return {}
  }
}

export default function Workshop() {
  const { t } = useTranslation()
  const { appName = '' } = useParams()

  const navigate = useNavigate()
  const [gameInfo, setGameInfo] = useState<GameInfo | null>(null)
  const title = gameInfo?.title ?? ''
  const stored = useMemo(() => loadView(appName), [appName])
  const [tab, setTab] = useState<WorkshopTab>(stored.tab ?? 'browse')
  const [searchInput, setSearchInput] = useState(stored.searchInput ?? '')
  const [search, setSearch] = useState(stored.searchInput ?? '')
  const [sortBy, setSortBy] = useState<SteamWorkshopSort>(
    stored.sortBy ?? 'trend'
  )
  const [pageSize, setPageSize] = useState(stored.pageSize ?? DEFAULT_PAGE_SIZE)
  const [updatesOnly, setUpdatesOnly] = useState(stored.updatesOnly ?? false)
  const [showMature, setShowMature] = useState(stored.showMature ?? false)
  const [tags, setTags] = useState<string[]>(stored.tags ?? [])
  const [listSort, setListSort] = useState<ListSort>(
    stored.listSort ?? 'updated'
  )
  const [tagGroups, setTagGroups] = useState<SteamWorkshopTagGroup[]>([])

  // Browse pages are cursor based
  const [cursors, setCursors] = useState<string[]>(
    stored.cursors?.length ? stored.cursors : ['*']
  )
  const [page, setPage] = useState(stored.page ?? 1)
  const [items, setItems] = useState<SteamWorkshopItem[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const { status, busy, refreshStatus, runAction } = useWorkshopStatus(appName)
  // Installed or favourites list
  const [listItems, setListItems] = useState<SteamWorkshopItem[]>([])
  const [listLoading, setListLoading] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => {
    void window.api
      .getGameInfo(appName, 'steam')
      .then((info) => setGameInfo(info ?? null))
      .catch(() => setGameInfo(null))
  }, [appName])

  useEffect(() => {
    let cancelled = false
    void window.api.getSteamWorkshopTags(appName).then((groups) => {
      if (!cancelled) setTagGroups(groups)
    })
    return () => {
      cancelled = true
    }
  }, [appName])

  const toggleTag = (tag: string) =>
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    )

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput), SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [searchInput])

  // New query restarts at page one
  const queryKey = JSON.stringify([appName, search, sortBy, pageSize, tags])
  const lastQueryKey = useRef(queryKey)
  useEffect(() => {
    if (lastQueryKey.current === queryKey) return
    lastQueryKey.current = queryKey
    setCursors(['*'])
    setPage(1)
  }, [queryKey])

  useEffect(() => {
    const view: StoredView = {
      tab,
      searchInput,
      sortBy,
      pageSize,
      updatesOnly,
      showMature,
      tags,
      listSort,
      cursors,
      page
    }
    sessionStorage.setItem(viewKey(appName), JSON.stringify(view))
  }, [
    appName,
    tab,
    searchInput,
    sortBy,
    pageSize,
    updatesOnly,
    showMature,
    tags,
    listSort,
    cursors,
    page
  ])

  // Browse tab
  const cursor = cursors[page - 1] ?? '*'
  useEffect(() => {
    if (tab !== 'browse') return
    let cancelled = false
    setLoading(true)
    setError(null)
    window.api
      .browseSteamWorkshop(appName, {
        search,
        // Relevance fits text search best
        sort: search && sortBy === 'trend' ? 'text' : sortBy,
        count: pageSize,
        cursor,
        tags
      })
      .then((result) => {
        if (cancelled) return
        setItems(result.items)
        setTotal(result.total)
        setCursors((prev) => {
          if (!result.nextCursor || result.nextCursor === cursor) return prev
          const next = prev.slice(0, page)
          next[page] = result.nextCursor
          return next
        })
      })
      .catch((err: unknown) => {
        if (cancelled) return
        window.api.logError(`Workshop browse failed: ${String(err)}`)
        setItems([])
        setError(
          t(
            'workshop.error',
            'Could not load the Workshop. Make sure you are logged in to Steam.'
          )
        )
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [tab, appName, search, sortBy, pageSize, cursor, page, tags, t])

  // Installed and favourites tabs
  const loadList = useCallback(async () => {
    if (tab === 'browse') return
    setListLoading(true)
    try {
      if (tab === 'favourites') {
        setListItems(await window.api.getSteamWorkshopFavorites(appName))
      } else {
        const rows = await refreshStatus()
        const ids = rows
          .filter((row) => row.installed || row.subscribed)
          .map((row) => row.id)
        const details = await window.api.getSteamWorkshopDetails(ids)
        setListItems(details.items)
      }
    } catch (err) {
      window.api.logError(`Workshop ${tab} failed: ${String(err)}`)
      setListItems([])
    } finally {
      setListLoading(false)
    }
  }, [tab, appName, refreshStatus])

  useEffect(() => {
    setListItems([])
    void loadList()
  }, [loadList])

  const handleAction = async (
    item: SteamWorkshopItem,
    action: SteamWorkshopAction
  ) => {
    setActionError(null)
    const error = await runAction(item, action)
    if (error !== null) {
      setActionError(
        t('workshop.actionError', '{{title}}: {{error}}', {
          title: item.title,
          error
        })
      )
    }
    if (tab === 'installed') await loadList()
  }

  const listFiltered = useMemo(() => {
    const query = searchInput.trim().toLowerCase()
    const filtered = listItems.filter((item) => {
      if (query && !item.title.toLowerCase().includes(query)) return false
      if (updatesOnly && !status.get(item.id)?.updateAvailable) return false
      if (!showMature && item.mature) return false
      if (!tags.every((tag) => item.tags.includes(tag))) return false
      return true
    })
    return filtered.sort(LIST_SORTERS[listSort])
  }, [listItems, searchInput, updatesOnly, showMature, status, tags, listSort])

  const isBrowse = tab === 'browse'
  const shown = isBrowse
    ? items.filter((item) => showMature || !item.mature)
    : listFiltered.slice((page - 1) * pageSize, page * pageSize)
  // Only reached pages are jumpable
  const totalPages = isBrowse
    ? Math.min(cursors.length, Math.max(1, Math.ceil(total / pageSize)))
    : Math.max(1, Math.ceil(listFiltered.length / pageSize))
  const isLoading = isBrowse ? loading : listLoading
  const itemCount = isBrowse ? total : listFiltered.length
  const updateCount = [...status.values()].filter(
    (row) => row.updateAvailable
  ).length

  const hasActiveFilters =
    searchInput !== '' ||
    sortBy !== 'trend' ||
    updatesOnly ||
    showMature ||
    tags.length > 0 ||
    listSort !== 'updated' ||
    pageSize !== DEFAULT_PAGE_SIZE

  const handleReset = () => {
    setSearchInput('')
    setSortBy('trend')
    setUpdatesOnly(false)
    setShowMature(false)
    setTags([])
    setListSort('updated')
    setPageSize(DEFAULT_PAGE_SIZE)
  }

  const sortOptions: { value: SteamWorkshopSort; label: string }[] = [
    { value: 'trend', label: t('workshop.sort.trend', 'Trending') },
    { value: 'popular', label: t('workshop.sort.popular', 'Most popular') },
    {
      value: 'subscriptions',
      label: t('workshop.sort.subscriptions', 'Most subscribed')
    },
    { value: 'recent', label: t('workshop.sort.recent', 'Most recent') },
    {
      value: 'updated',
      label: t('workshop.sort.updated', 'Recently updated')
    },
    { value: 'text', label: t('workshop.sort.text', 'Relevance') }
  ]

  const listSortOptions: { value: ListSort; label: string }[] = [
    {
      value: 'updated',
      label: t('workshop.sort.updated', 'Recently updated')
    },
    { value: 'created', label: t('workshop.sort.recent', 'Most recent') },
    { value: 'title', label: t('workshop.sort.title', 'Title (A-Z)') }
  ]

  return (
    <div className="discountsScreen workshopScreen">
      <div className="discountsScreen__topbar">
        <h2 className="discountsScreen__header workshopScreen__header">
          <BackButton
            to={gameInfo ? `/gamepage/steam/${appName}` : '/'}
            label={t('workshop.back', 'Back to game')}
            iconOnly
            // GamePage needs gameInfo state
            state={gameInfo ? { gameInfo } : undefined}
            onClick={(event) => {
              const idx = (window.history.state as { idx?: number } | null)?.idx
              if (idx) {
                event.preventDefault()
                void navigate(-1)
              }
            }}
          />
          {t('workshop.title', 'Workshop')}
          {title && <span className="workshopScreen__game">{title}</span>}
        </h2>

        <SegmentedControl
          className="discountsScreen__storeTabs"
          aria-label={t('workshop.tabs.label', 'Workshop view')}
          value={tab}
          onChange={(value) => {
            setTab(value)
            setPage(1)
          }}
          items={[
            { value: 'browse', label: t('workshop.tabs.browse', 'Browse') },
            {
              value: 'installed',
              label:
                updateCount > 0
                  ? t('workshop.tabs.installedUpdates', 'Installed ({{n}})', {
                      n: updateCount
                    })
                  : t('workshop.tabs.installed', 'Installed')
            },
            {
              value: 'favourites',
              label: t('workshop.tabs.favourites', 'Favourites')
            }
          ]}
        />
      </div>

      <div className="discountsScreen__body">
        <aside
          className="discountFilters"
          aria-label={t('header.filters', 'Filters')}
        >
          <div className="discountFilters__sticky">
            <div className="discountFilters__head">
              <h3 className="discountFilters__title">
                {t('header.filters', 'Filters')}
              </h3>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleReset}
                disabled={!hasActiveFilters}
              >
                {t('header.reset', 'Reset')}
              </Button>
            </div>

            <SearchBar
              value={searchInput}
              onInputChanged={setSearchInput}
              placeholder={t('workshop.search', 'Search the Workshop')}
            />
          </div>

          <div className="discountFilters__sections">
            {isBrowse && (
              <FilterSection label={t('discounts.filters.sort', 'Sort by')}>
                <SelectField
                  htmlId="workshopFilters__sort"
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(e.target.value as SteamWorkshopSort)
                  }
                  extraClass="discountFilters__dropdown"
                >
                  {sortOptions.map((option) => (
                    <MenuItem key={option.value} value={option.value}>
                      {option.label}
                    </MenuItem>
                  ))}
                </SelectField>
              </FilterSection>
            )}

            {!isBrowse && (
              <FilterSection label={t('discounts.filters.sort', 'Sort by')}>
                <SelectField
                  htmlId="workshopFilters__listSort"
                  value={listSort}
                  onChange={(e) => setListSort(e.target.value as ListSort)}
                  extraClass="discountFilters__dropdown"
                >
                  {listSortOptions.map((option) => (
                    <MenuItem key={option.value} value={option.value}>
                      {option.label}
                    </MenuItem>
                  ))}
                </SelectField>
              </FilterSection>
            )}

            {tagGroups.map((group) => (
              <FilterSection
                key={group.name || 'categories'}
                label={
                  group.name || t('workshop.filters.categories', 'Categories')
                }
              >
                {group.tags.map((tag) => (
                  <Chip
                    key={tag.name}
                    active={tags.includes(tag.name)}
                    onClick={() => toggleTag(tag.name)}
                  >
                    {tag.label}
                  </Chip>
                ))}
              </FilterSection>
            ))}

            <FilterSection
              className="workshopScreen__pageSize"
              label={
                <>
                  {t('discounts.filters.pageSize', 'Per page')}
                  {!isLoading && itemCount > 0 && (
                    <span className="workshopScreen__count">
                      {t('workshop.total', '{{count}} items', {
                        count: itemCount
                      })}
                    </span>
                  )}
                </>
              }
            >
              <SelectField
                htmlId="workshopFilters__pageSize"
                value={String(pageSize)}
                onChange={(e) => setPageSize(Number(e.target.value))}
                extraClass="discountFilters__dropdown"
              >
                {PAGE_SIZE_OPTIONS.map((n) => (
                  <MenuItem key={n} value={String(n)}>
                    {n}
                  </MenuItem>
                ))}
              </SelectField>
            </FilterSection>

            <FilterSection label={t('header.display', 'Display')}>
              {!isBrowse && (
                <Chip
                  active={updatesOnly}
                  icon={<Icon glyph={RefreshCw} size="md" />}
                  onClick={() => setUpdatesOnly(!updatesOnly)}
                >
                  {t('workshop.filters.updatesOnly', 'Updates only')}
                </Chip>
              )}
              <Chip
                active={showMature}
                icon={<Icon glyph={Eye} size="md" />}
                onClick={() => setShowMature(!showMature)}
              >
                {t('discounts.filters.showMature', 'Show NSFW')}
              </Chip>
            </FilterSection>
          </div>
        </aside>

        <div className="discountsScreen__main">
          {actionError && (
            <p className="discountsScreen__message workshopScreen__error">
              {actionError}
            </p>
          )}
          {isLoading ? (
            <UpdateComponent
              message={t('workshop.loading', 'Loading Workshop items...')}
            />
          ) : isBrowse && error ? (
            <p className="discountsScreen__message">{error}</p>
          ) : shown.length === 0 ? (
            <p className="discountsScreen__message">
              {isBrowse
                ? t('workshop.empty', 'No Workshop items found.')
                : tab === 'favourites'
                  ? t(
                      'workshop.emptyFavourites',
                      'No favourites yet. Use the heart on an item page to add one.'
                    )
                  : t(
                      'workshop.emptyInstalled',
                      'No installed or subscribed Workshop items.'
                    )}
            </p>
          ) : (
            <>
              <div className="discountsScreen__grid">
                {shown.map((item) => (
                  <WorkshopCard
                    key={item.id}
                    appId={appName}
                    item={item}
                    status={status.get(item.id)}
                    busy={busy.get(item.id)}
                    onAction={(target, action) =>
                      void handleAction(target, action)
                    }
                  />
                ))}
              </div>

              <DiscountPagination
                page={Math.min(page, totalPages)}
                totalPages={totalPages}
                onChange={setPage}
              />
            </>
          )}
        </div>
      </div>
    </div>
  )
}
