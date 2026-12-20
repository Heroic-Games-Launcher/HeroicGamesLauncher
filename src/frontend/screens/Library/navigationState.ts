export interface LibraryNavigationState {
  alphabetFilterLetter: string | null
  scrollPosition: number
}

export interface LibraryLocationState {
  restoreLibraryState?: boolean
}

let rememberedState: LibraryNavigationState | null = null

export function rememberLibraryNavigationState(
  state: LibraryNavigationState
): void {
  rememberedState = state
}

export function getRememberedLibraryNavigationState(): LibraryNavigationState | null {
  return rememberedState
}

export function clearRememberedLibraryNavigationState(): void {
  rememberedState = null
}
