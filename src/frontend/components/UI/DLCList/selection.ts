export type DlcMasterState = 'all' | 'partial' | 'none'

export function getDlcMasterState(
  selected: string[],
  all: string[]
): DlcMasterState {
  const selectedCount = all.filter((id) => selected.includes(id)).length

  if (selectedCount === 0) {
    return 'none'
  }

  return selectedCount === all.length ? 'all' : 'partial'
}

export function toggleAllDlcs(state: DlcMasterState, all: string[]): string[] {
  return state === 'all' ? [] : [...all]
}
