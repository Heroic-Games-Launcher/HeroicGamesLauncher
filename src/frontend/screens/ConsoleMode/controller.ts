export type ControllerLayout =
  | 'ps4'
  | 'ps5'
  | 'xbox'
  | 'nintendo'
  | 'steam-deck'

const BTN_ACTION = 0
const BTN_BACK = 1
export const BTN_R2 = 7
export const BTN_SELECT = 8

export const getActionButtonLabel = (layout: ControllerLayout) =>
  layout.startsWith('ps') ? '✕' : 'A'

export const getBackButtonIndex = (layout: ControllerLayout) =>
  layout === 'nintendo' ? BTN_ACTION : BTN_BACK

export function detectControllerLayout(id: string): ControllerLayout {
  if (/054c|PS3|054c.*09cc|0268|'2563.*0523/i.test(id)) return 'ps4'
  if (/054c.*0ce6/i.test(id)) return 'ps5'
  if (/28de.*11ff/.test(id)) return 'steam-deck'
  if (/microsoft|xbox/i.test(id)) return 'xbox'
  if (/nintendo|057e|switch|joy.?con|pro.?controller/i.test(id))
    return 'nintendo'
  return 'xbox'
}

export const getBackButtonLabel = (layout: ControllerLayout) =>
  layout.startsWith('ps') ? '◯' : 'B'

// Select/Start names differ per family
export const getSelectButtonLabel = (layout: ControllerLayout) => {
  if (layout.startsWith('ps')) return 'Share'
  if (layout === 'nintendo') return '-'
  return 'View'
}
export const getR2ButtonLabel = (layout: ControllerLayout) => {
  if (layout.startsWith('ps')) return 'R2'
  if (layout === 'nintendo') return 'ZR'
  return 'RT'
}
