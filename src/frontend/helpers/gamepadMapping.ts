import type { RemappableGamepadAction } from 'common/types'

export const DEFAULT_GAMEPAD_BUTTONS: Record<
  RemappableGamepadAction,
  number | null
> = {
  mainAction: 0,
  back: 1,
  rightClick: 2,
  altAction: 3,
  prevPage: 4,
  nextPage: 5,
  prevTab: 6,
  nextTab: 7,
  enter: 10,
  guide: 16
}

export const getMappedButtonFrom = (
  mapping: Partial<Record<RemappableGamepadAction, number | null>>,
  action: RemappableGamepadAction
) => {
  const override = mapping[action]
  return override === undefined ? DEFAULT_GAMEPAD_BUTTONS[action] : override
}
