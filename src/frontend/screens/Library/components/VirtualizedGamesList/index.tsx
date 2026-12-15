import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState
} from 'react'
import GamesList, { GamesListProps } from '../GamesList'
import {
  defaultRangeExtractor,
  Range,
  useVirtualizer
} from '@tanstack/react-virtual'
import {
  computeLibraryGridMove,
  focusLibraryGameByIndex,
  getFocusedLibraryGameIndex,
  setLibraryNavigationHandler
} from 'frontend/helpers/libraryFocus'

const GRID_MIN_COL_WIDTH = 190
const GRID_COL_GAP = 20
const GRID_ROW_GAP = 28
const GRID_ASPECT_RATIO = 3 / 4
const LIST_ASPECT_RATIO = 4 / 1
const LIST_MIN_COL_WIDTH = 400
const LIST_GAP = 10
const ROW_HORIZONTAL_PADDING = 32
const DEFAULT_SCROLL_PADDING_START = 220
const SCROLL_PADDING_END = 80

const VirtualizedGamesList = (props: GamesListProps) => {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const pendingFocusIndexRef = useRef<number | null>(null)
  const [contentWidth, setContentWidth] = useState(1200)
  const [contentMargin, setContentMargin] = useState(300)
  const [scrollPaddingStart, setScrollPaddingStart] = useState(
    DEFAULT_SCROLL_PADDING_START
  )
  const [focusedRow, setFocusedRow] = useState<number | null>(null)

  const isListLayout = props.layout === 'list'

  const MIN_COL_WIDTH = isListLayout ? LIST_MIN_COL_WIDTH : GRID_MIN_COL_WIDTH
  const ASPECT_RATIO = isListLayout ? LIST_ASPECT_RATIO : GRID_ASPECT_RATIO
  const GAP = isListLayout ? LIST_GAP : GRID_COL_GAP

  const rawRowElements = contentWidth / MIN_COL_WIDTH
  const totalElementsArea =
    contentWidth - ROW_HORIZONTAL_PADDING - GAP * (rawRowElements - 1)
  const rowElements = Math.max(1, Math.floor(totalElementsArea / MIN_COL_WIDTH))
  const rowCount = Math.ceil(props.library.length / rowElements)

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

  const libraryVirtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => document.body,
    estimateSize: () =>
      Math.ceil(totalElementsArea / rowElements / ASPECT_RATIO),
    gap: isListLayout ? LIST_GAP : GRID_ROW_GAP,
    overscan: 2,
    scrollPaddingStart,
    scrollPaddingEnd: SCROLL_PADDING_END,
    paddingEnd: isListLayout ? 16 : 48,
    scrollMargin: contentMargin,
    rangeExtractor,
    useScrollendEvent: true,
    useFlushSync: false,
    directDomUpdates: true,
    directDomUpdatesMode: 'transform'
  })

  const scrollToRow = useCallback(
    (rowIndex: number) => {
      libraryVirtualizer.scrollToIndex(rowIndex, { align: 'auto' })
    },
    [libraryVirtualizer]
  )

  const handleContainerRef = useCallback((node: HTMLDivElement | null) => {
    containerRef.current = node
  }, [])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const stickyTop = document.querySelector<HTMLElement>('.libraryStickyTop')

    const updateStickyPadding = () => {
      const height = stickyTop
        ? Math.round(stickyTop.getBoundingClientRect().height)
        : 0
      if (height > 0) {
        setScrollPaddingStart((prev) => (prev === height ? prev : height))
      }
    }

    setContentWidth(container.clientWidth || 1200)
    setContentMargin(container.offsetTop || 300)
    updateStickyPadding()

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === stickyTop) {
          updateStickyPadding()
          continue
        }
        if (entry.contentBoxSize) {
          setContentWidth(entry.contentRect.width)
          setContentMargin(container.offsetTop || 300)
        }
        libraryVirtualizer.measure()
      }
    })

    observer.observe(container)
    if (stickyTop) observer.observe(stickyTop)
    return () => {
      observer.disconnect()
    }
  }, [libraryVirtualizer])

  useEffect(() => {
    pendingFocusIndexRef.current = null
    setFocusedRow((prev) => (prev !== null && prev >= rowCount ? null : prev))
  }, [props.library, rowCount])

  useEffect(() => {
    setLibraryNavigationHandler((direction) => {
      const container = containerRef.current
      const currentIndex = getFocusedLibraryGameIndex(container)
      if (currentIndex === null) return false

      const move = computeLibraryGridMove(
        currentIndex,
        direction,
        rowElements,
        props.library.length
      )
      if (!move.handled) return false
      if (move.nextIndex === null) return true

      const nextRow = Math.floor(move.nextIndex / rowElements)
      pendingFocusIndexRef.current = move.nextIndex
      setFocusedRow(nextRow)
      scrollToRow(nextRow)

      if (focusLibraryGameByIndex(container, move.nextIndex)) {
        pendingFocusIndexRef.current = null
      }
      return true
    })

    return () => setLibraryNavigationHandler(null)
  }, [rowElements, props.library.length, scrollToRow])

  useLayoutEffect(() => {
    const pendingIndex = pendingFocusIndexRef.current
    if (pendingIndex === null) return
    if (focusLibraryGameByIndex(containerRef.current, pendingIndex)) {
      pendingFocusIndexRef.current = null
    }
  })

  return (
    <GamesList
      {...props}
      containerRef={handleContainerRef}
      virtualizer={libraryVirtualizer}
      rowElements={rowElements}
      onFocusRow={setFocusedRow}
      scrollToRow={scrollToRow}
    />
  )
}

export default React.memo(VirtualizedGamesList)
