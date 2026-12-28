import { MODAL_SELECTOR } from './settingsFocus'

export type LibraryNavigateDirection = 'up' | 'down' | 'left' | 'right'

export type LibraryNavigationHandler = (
  direction: LibraryNavigateDirection
) => boolean

export interface LibraryGridMove {
  handled: boolean
  nextIndex: number | null
}

let activeHandler: LibraryNavigationHandler | null = null

export function setLibraryNavigationHandler(
  handler: LibraryNavigationHandler | null
) {
  activeHandler = handler
}

export function moveLibraryGridFocus(
  direction: LibraryNavigateDirection
): boolean {
  return activeHandler ? activeHandler(direction) : false
}

export function computeLibraryGridMove(
  currentIndex: number,
  direction: LibraryNavigateDirection,
  columns: number,
  totalItems: number
): LibraryGridMove {
  if (
    columns < 1 ||
    totalItems < 1 ||
    currentIndex < 0 ||
    currentIndex >= totalItems
  ) {
    return { handled: false, nextIndex: null }
  }

  const row = Math.floor(currentIndex / columns)
  const col = currentIndex % columns
  const rowCount = Math.ceil(totalItems / columns)

  switch (direction) {
    case 'left':
      if (col === 0) return { handled: false, nextIndex: null }
      return { handled: true, nextIndex: currentIndex - 1 }
    case 'right':
      if (col >= columns - 1 || currentIndex >= totalItems - 1) {
        return { handled: true, nextIndex: null }
      }
      return { handled: true, nextIndex: currentIndex + 1 }
    case 'up':
      if (row === 0) return { handled: false, nextIndex: null }
      return { handled: true, nextIndex: (row - 1) * columns + col }
    case 'down':
      if (row >= rowCount - 1) {
        return { handled: true, nextIndex: null }
      }
      return {
        handled: true,
        nextIndex: Math.min((row + 1) * columns + col, totalItems - 1)
      }
  }
}

export function getFocusedLibraryGameIndex(
  container: HTMLElement | null
): number | null {
  if (!container) return null
  const active = document.activeElement as HTMLElement | null
  if (!active || !container.contains(active)) return null
  if (active.closest(MODAL_SELECTOR) || active.closest('.MuiPopover-root')) {
    return null
  }

  const card = active.closest<HTMLElement>('[data-game-index]')
  if (!card || !container.contains(card)) return null

  const rawIndex = card.dataset.gameIndex
  if (rawIndex === undefined) return null
  const index = Number(rawIndex)
  return Number.isInteger(index) ? index : null
}

export function focusLibraryGameByIndex(
  container: HTMLElement | null,
  index: number
): boolean {
  if (!container) return false
  const link = container.querySelector<HTMLElement>(
    `[data-game-index="${index}"] .gameCard > a, [data-game-index="${index}"] .gameListItem > a`
  )
  if (!link) return false
  link.focus({ preventScroll: true })
  return true
}
