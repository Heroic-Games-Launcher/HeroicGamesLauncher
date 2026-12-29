import { ValidGamepadAction } from 'common/types'
import { checkStandard } from '../gamepad_layouts/standard'
import { DEFAULT_GAMEPAD_BUTTONS, getMappedButtonFrom } from '../gamepadMapping'

const buttonsWith = (pressed: number[]) =>
  Array.from(
    { length: 17 },
    (_, index) =>
      ({
        pressed: pressed.includes(index),
        value: pressed.includes(index) ? 1 : 0
      }) as GamepadButton
  )

const collect = (
  pressed: number[],
  overrides: Parameters<typeof checkStandard>[4] = {}
) => {
  const actions: ValidGamepadAction[] = []
  checkStandard(
    buttonsWith(pressed),
    [],
    0,
    (action, isPressed) => {
      if (isPressed) actions.push(action)
    },
    overrides
  )
  return actions
}

describe('standard gamepad tab triggers', () => {
  it('uses L2/R2 when there are no overrides', () => {
    expect(collect([6])).toContain('prevTab')
    expect(collect([7])).toContain('nextTab')
  })

  it('respects an explicit override', () => {
    expect(collect([7], { prevTab: 7, nextTab: null })).toContain('prevTab')
    expect(collect([6], { prevTab: null, nextTab: null })).not.toContain(
      'prevTab'
    )
  })
})

describe('gamepad tab mapping', () => {
  it('defaults to L2/R2 and respects saved overrides', () => {
    expect(DEFAULT_GAMEPAD_BUTTONS.prevTab).toBe(6)
    expect(DEFAULT_GAMEPAD_BUTTONS.nextTab).toBe(7)
    expect(getMappedButtonFrom({}, 'prevTab')).toBe(6)
    expect(getMappedButtonFrom({ prevTab: 3 }, 'prevTab')).toBe(3)
    expect(getMappedButtonFrom({ prevTab: null }, 'prevTab')).toBeNull()
  })
})
