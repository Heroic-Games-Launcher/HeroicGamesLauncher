import { useCallback, useContext, useEffect, useRef } from 'react'
import { GameInfo, Runner } from 'common/types'
import { supportsCapability } from 'common/runnerCapabilities'
import cx from 'classnames'
import GameCard from '../GameCard'
import ContextProvider from 'frontend/state/ContextProvider'
import { ReactVirtualizer } from '@tanstack/react-virtual'
import { MODAL_SELECTOR } from 'frontend/helpers/settingsFocus'

export interface GamesListProps {
  library: GameInfo[]
  layout?: string
  isFirstLane?: boolean
  handleGameCardClick: (
    app_name: string,
    runner: Runner,
    gameInfo: GameInfo
  ) => void
  onlyInstalled?: boolean
  isRecent?: boolean
  isFavourite?: boolean
  containerRef?: (node: HTMLDivElement | null) => void
  virtualizer?: ReactVirtualizer<HTMLElement, Element>
  rowElements?: number
  onFocusRow?: (rowIndex: number | null) => void
  scrollToRow?: (rowIndex: number) => void
}

const GamesList = ({
  library = [],
  layout = 'grid',
  handleGameCardClick,
  isFirstLane = false,
  onlyInstalled = false,
  isRecent = false,
  isFavourite = false,
  containerRef,
  virtualizer,
  onFocusRow,
  scrollToRow,
  rowElements
}: GamesListProps): JSX.Element => {
  const {
    gameUpdates,
    allTilesInColor,
    titlesAlwaysVisible,
    activeController
  } = useContext(ContextProvider)
  const listRef = useRef<HTMLDivElement | null>(null)

  const setListRef = useCallback(
    (node: HTMLDivElement | null) => {
      listRef.current = node
      containerRef?.(node)
    },
    [containerRef]
  )

  useEffect(() => {
    const el = listRef.current
    if (!el || !onFocusRow) {
      return
    }

    const handleFocusIn = (ev: FocusEvent) => {
      const target = ev.target as HTMLElement | null
      const row = target?.closest<HTMLElement>('.rowLane')
      const rowIndex = row?.dataset.index
      if (rowIndex !== undefined) {
        onFocusRow(Number(rowIndex))
      }
    }

    const handleFocusOut = (ev: FocusEvent) => {
      const nextTarget = ev.relatedTarget as HTMLElement | null
      if (!nextTarget) return
      if (el.contains(nextTarget)) return
      if (
        nextTarget.closest(MODAL_SELECTOR) ||
        nextTarget.closest('.MuiPopover-root')
      ) {
        return
      }
      onFocusRow(null)
    }

    el.addEventListener('focusin', handleFocusIn)
    el.addEventListener('focusout', handleFocusOut)

    return () => {
      el.removeEventListener('focusin', handleFocusIn)
      el.removeEventListener('focusout', handleFocusOut)
    }
  }, [onFocusRow])

  useEffect(() => {
    const el = listRef.current
    if (!el || !activeController) {
      return
    }

    const handleFocus = (ev: FocusEvent) => {
      const target = ev.target as HTMLElement | null
      if (!target) return

      if (virtualizer) {
        const row = target.closest<HTMLElement>('.rowLane')
        const rowIndex = row?.dataset.index
        if (rowIndex !== undefined) {
          if (scrollToRow) {
            scrollToRow(Number(rowIndex))
          } else {
            virtualizer.scrollToIndex(Number(rowIndex), { align: 'auto' })
          }
        }
        return
      }

      const card = target.closest<HTMLElement>('.gameCard, .gameListItem')
      card?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }

    el.addEventListener('focus', handleFocus, { capture: true })

    return () => {
      el.removeEventListener('focus', handleFocus, { capture: true })
    }
  }, [activeController, virtualizer, scrollToRow])

  const mapper = virtualizer
    ? virtualizer.getVirtualItems()
    : [
        {
          index: 0,
          key: 'library_row',
          start: 0,
          size: undefined
        }
      ]

  const containerStyle = !library.length
    ? { backgroundColor: 'transparent' }
    : virtualizer
      ? {
          height: `${virtualizer.getTotalSize()}px`,
          position: 'relative' as const,
          paddingBottom: 0
        }
      : undefined

  return (
    <div
      style={containerStyle}
      className={cx({
        gameList: layout === 'grid',
        gameListLayout: layout === 'list',
        firstLane: isFirstLane,
        allTilesInColor,
        titlesAlwaysVisible
      })}
      ref={setListRef}
    >
      {!!library.length &&
        mapper.map((i) => {
          const row = rowElements
            ? library.slice(
                i.index * rowElements,
                i.index * rowElements + rowElements
              )
            : library

          return (
            <div
              className="rowLane"
              key={`game-list-row-${i.key}`}
              data-index={virtualizer ? i.index : undefined}
              ref={virtualizer ? virtualizer.measureElement : undefined}
              style={
                virtualizer && rowElements
                  ? {
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      gridTemplateRows: i.size ? `${i.size}px` : undefined,
                      gridTemplateColumns: `repeat(${rowElements}, minmax(0, 1fr))`,
                      transform: `translateY(${i.start - virtualizer.options.scrollMargin}px)`
                    }
                  : undefined
              }
            >
              {row.map((gameInfo, index) => {
                const { app_name, is_installed, runner } = gameInfo
                const isJustPlayed =
                  (isFavourite || isRecent) && i.index === 0 && index === 0
                let is_dlc = false
                if (gameInfo.runner !== 'sideload') {
                  is_dlc = gameInfo.install.is_dlc ?? false
                }

                if (is_dlc) {
                  return null
                }
                if (!is_installed && onlyInstalled) {
                  return null
                }

                const hasUpdate =
                  supportsCapability(runner, 'update') &&
                  is_installed &&
                  gameUpdates?.includes(app_name)
                return (
                  <GameCard
                    key={`${gameInfo.runner}_${gameInfo.app_name}${isFirstLane ? '_firstlane' : ''}`}
                    layout={layout}
                    hasUpdate={hasUpdate}
                    handleGameCardClick={handleGameCardClick}
                    forceCard={layout === 'grid'}
                    isRecent={isRecent}
                    gameInfo={gameInfo}
                    justPlayed={isJustPlayed}
                    dataTour={
                      i.index === 0 && index === 0
                        ? 'library-game-card'
                        : undefined
                    }
                    dataGameIndex={
                      rowElements ? i.index * rowElements + index : undefined
                    }
                  />
                )
              })}
            </div>
          )
        })}
    </div>
  )
}

export default GamesList
