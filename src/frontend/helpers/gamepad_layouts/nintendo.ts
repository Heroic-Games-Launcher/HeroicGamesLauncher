// Holds layouts for different Nintendo official and clone controllers

import { RemappableGamepadAction, ValidGamepadAction } from 'common/types'
import { getMappedButtonFrom } from '../gamepadMapping'

type ButtonOverrides = Partial<Record<RemappableGamepadAction, number | null>>

export function checkN64Switch(
  buttons: readonly GamepadButton[],
  axes: readonly number[],
  controllerIndex: number,
  checkAction: (
    action: ValidGamepadAction,
    pressed: boolean,
    ctrlIdx: number
  ) => void
) {
  const B = buttons[1],
    A = buttons[0],
    //CUp = buttons[10],
    CDown = buttons[3],
    CLeft = buttons[4],
    //CRight = buttons[2],
    guideButton = buttons[11],
    stickAxisX = axes[0],
    stickAxisY = axes[1],
    DpadAxisX : number = axes[2],
    DpadAxisY : number = axes[3]

  checkAction('mainAction', A?.pressed, controllerIndex)
  checkAction('back', B?.pressed, controllerIndex)
  checkAction('altAction', CDown?.pressed, controllerIndex)
  checkAction('rightClick', CLeft?.pressed, controllerIndex)
  checkAction('rightStickLeft', stickAxisX < -0.5, controllerIndex)
  checkAction('rightStickRight', stickAxisX > 0.5, controllerIndex)
  checkAction('rightStickUp', stickAxisY < -0.5, controllerIndex)
  checkAction('rightStickDown', stickAxisY > 0.5, controllerIndex)
  checkAction('padLeft', DpadAxisX < -0.5, controllerIndex)
  checkAction('padRight', DpadAxisX > 0.5, controllerIndex)
  checkAction('padUp', DpadAxisY < -0.5, controllerIndex)
  checkAction('padDown', DpadAxisY > 0.5, controllerIndex)
  checkAction('guide', guideButton?.pressed, controllerIndex)
}

export function checkGameCube(
  buttons: readonly GamepadButton[],
  axes: readonly number[],
  controllerIndex: number,
  checkAction: (
    action: ValidGamepadAction,
    pressed: boolean,
    ctrlIdx: number
  ) => void
) {
  const A = buttons[0],
    X = buttons[1],
    Y = buttons[2],
    B = buttons[3],
    // LT = buttons[4],
    // RT = buttons[5],
    // Z = buttons[6],
    // Start = buttons[7],
    up = buttons[8],
    down = buttons[9],
    left = buttons[10],
    right = buttons[11],
    leftAxisX = axes[0],
    leftAxisY = axes[1],
    rightAxisX = axes[3],
    rightAxisY = axes[4]

  checkAction('padUp', up.pressed, controllerIndex)
  checkAction('padDown', down.pressed, controllerIndex)
  checkAction('padLeft', left.pressed, controllerIndex)
  checkAction('padRight', right.pressed, controllerIndex)
  checkAction('leftStickLeft', leftAxisX < -0.5, controllerIndex)
  checkAction('leftStickRight', leftAxisX > 0.5, controllerIndex)
  checkAction('leftStickUp', leftAxisY < -0.5, controllerIndex)
  checkAction('leftStickDown', leftAxisY > 0.5, controllerIndex)
  checkAction('rightStickLeft', rightAxisX < -0.5, controllerIndex)
  checkAction('rightStickRight', rightAxisX > 0.5, controllerIndex)
  checkAction('rightStickUp', rightAxisY < -0.5, controllerIndex)
  checkAction('rightStickDown', rightAxisY > 0.5, controllerIndex)
  checkAction('mainAction', A.pressed, controllerIndex)
  checkAction('back', B.pressed, controllerIndex)
  checkAction('altAction', Y.pressed, controllerIndex)
  checkAction('rightClick', X.pressed, controllerIndex)
}

// Nintendo Switch Pro Controller / Joy-Cons (Vendor: 057e)
// Chromium reports these with the "standard" mapping by physical position,
// so buttons[0] is the bottom button (labeled B on Switch) and buttons[1] is
// the right button (labeled A). We swap the face buttons so the A/B and X/Y
// actions match the Nintendo labels shown in the UI.
export function checkNintendo(
  buttons: readonly GamepadButton[],
  axes: readonly number[],
  controllerIndex: number,
  checkAction: (
    action: ValidGamepadAction,
    pressed: boolean,
    ctrlIdx: number
  ) => void,
  overrides: ButtonOverrides = {}
) {
  const B = buttons[0], // bottom button
    A = buttons[1], // right button
    Y = buttons[2], // left button
    X = buttons[3], // top button
    up = buttons[12],
    down = buttons[13],
    left = buttons[14],
    right = buttons[15],
    guideButton = buttons[16],
    leftAxisX = axes[0],
    leftAxisY = axes[1],
    rightAxisX = axes[2],
    rightAxisY = axes[3]

  const button = (
    action: RemappableGamepadAction,
    fallback: GamepadButton | undefined
  ) => {
    const override = overrides[action]
    if (override === null) return undefined
    return override === undefined ? fallback : buttons[override]
  }

  const pressed = (button: GamepadButton | undefined) =>
    !!button && (button.pressed || button.value > 0.5)

  const mappedButton = (action: RemappableGamepadAction) => {
    const index = getMappedButtonFrom(overrides, action)
    return index === null ? undefined : buttons[index]
  }

  checkAction(
    'mainAction',
    button('mainAction', A)?.pressed ?? false,
    controllerIndex
  )
  checkAction('back', button('back', B)?.pressed ?? false, controllerIndex)
  checkAction(
    'altAction',
    button('altAction', Y)?.pressed ?? false,
    controllerIndex
  )
  checkAction(
    'rightClick',
    button('rightClick', X)?.pressed ?? false,
    controllerIndex
  )
  checkAction(
    'enter',
    button('enter', buttons[10])?.pressed ?? false,
    controllerIndex
  ) // L3
  checkAction('prevTab', pressed(mappedButton('prevTab')), controllerIndex)
  checkAction('nextTab', pressed(mappedButton('nextTab')), controllerIndex)
  checkAction('leftStickLeft', leftAxisX < -0.5, controllerIndex)
  checkAction('leftStickRight', leftAxisX > 0.5, controllerIndex)
  checkAction('leftStickUp', leftAxisY < -0.5, controllerIndex)
  checkAction('leftStickDown', leftAxisY > 0.5, controllerIndex)
  checkAction('rightStickLeft', rightAxisX < -0.5, controllerIndex)
  checkAction('rightStickRight', rightAxisX > 0.5, controllerIndex)
  checkAction('rightStickUp', rightAxisY < -0.5, controllerIndex)
  checkAction('rightStickDown', rightAxisY > 0.5, controllerIndex)
  checkAction('padUp', up?.pressed ?? false, controllerIndex)
  checkAction('padDown', down?.pressed ?? false, controllerIndex)
  checkAction('padLeft', left?.pressed ?? false, controllerIndex)
  checkAction('padRight', right?.pressed ?? false, controllerIndex)
  checkAction(
    'guide',
    button('guide', guideButton)?.pressed ?? false,
    controllerIndex
  )
}

export function checkWiiU(
  buttons: readonly GamepadButton[],
  axes: readonly number[],
  controllerIndex: number,
  checkAction: (
    action: ValidGamepadAction,
    pressed: boolean,
    ctrlIdx: number
  ) => void,
  overrides: ButtonOverrides = {}
) {
  const B = buttons[0], // bottom button
    A = buttons[1], // right button
    Y = buttons[3], // left button
    X = buttons[2], // top button
    up = buttons[13],
    down = buttons[14],
    left = buttons[15],
    right = buttons[16],
    guideButton = buttons[10],
    leftAxisX = axes[0],
    leftAxisY = axes[1],
    rightAxisX = axes[2],
    rightAxisY = axes[3]
  
  const button = (
    action: RemappableGamepadAction,
    fallback: GamepadButton | undefined
  ) => {
    const override = overrides[action]
    if (override === null) return undefined
    return override === undefined ? fallback : buttons[override]
  }

  const pressed = (button: GamepadButton | undefined) =>
    !!button && (button.pressed || button.value > 0.5)

  const mappedButton = (action: RemappableGamepadAction) => {
    const index = getMappedButtonFrom(overrides, action)
    return index === null ? undefined : buttons[index]
  }

  checkAction(
    'mainAction',
    button('mainAction', A)?.pressed ?? false,
    controllerIndex
  )
  checkAction('back', button('back', B)?.pressed ?? false, controllerIndex)
  checkAction(
    'altAction',
    button('altAction', Y)?.pressed ?? false,
    controllerIndex
  )
  checkAction(
    'rightClick',
    button('rightClick', X)?.pressed ?? false,
    controllerIndex
  )
  checkAction(
    'enter',
    button('enter', buttons[10])?.pressed ?? false,
    controllerIndex
  ) // L3
  checkAction('prevTab', pressed(mappedButton('prevTab')), controllerIndex)
  checkAction('nextTab', pressed(mappedButton('nextTab')), controllerIndex)
  checkAction('leftStickLeft', leftAxisX < -0.5, controllerIndex)
  checkAction('leftStickRight', leftAxisX > 0.5, controllerIndex)
  checkAction('leftStickUp', leftAxisY < -0.5, controllerIndex)
  checkAction('leftStickDown', leftAxisY > 0.5, controllerIndex)
  checkAction('rightStickLeft', rightAxisX < -0.5, controllerIndex)
  checkAction('rightStickRight', rightAxisX > 0.5, controllerIndex)
  checkAction('rightStickUp', rightAxisY < -0.5, controllerIndex)
  checkAction('rightStickDown', rightAxisY > 0.5, controllerIndex)
  checkAction('padUp', up?.pressed ?? false, controllerIndex)
  checkAction('padDown', down?.pressed ?? false, controllerIndex)
  checkAction('padLeft', left?.pressed ?? false, controllerIndex)
  checkAction('padRight', right?.pressed ?? false, controllerIndex)
  checkAction(
    'guide',
    button('guide', guideButton)?.pressed ?? false,
    controllerIndex
  )
}

// Generic USB Joystick (Vendor: 0079 Product: 0006)
export function checkN64Clone1(
  buttons: readonly GamepadButton[],
  axes: readonly number[],
  controllerIndex: number,
  checkAction: (
    action: ValidGamepadAction,
    pressed: boolean,
    ctrlIdx: number
  ) => void
) {
  const // CUp = buttons[0],
    // CRight = buttons[1],
    CDown = buttons[2],
    // CUp = buttons[3],
    // L = buttons[4],
    // R = buttons[5],
    A = buttons[6],
    Z = buttons[7],
    B = buttons[8],
    // Start = buttons[9],
    axisX = axes[0],
    axisY = axes[1],
    dPadAxis = axes[9]

  // dPad values are mapped to AXIS 9 as:
  // up: -1
  // up-right: -0.71429
  // right: -0.42857
  // down-right: -0.14286
  // down: 0.14286
  // down-left: 0.42857
  // left: 0.71429
  // up-left: 1

  // we multiply by 10 and round to digit we want
  // -1 -> -10
  // -0.71429 -> -7
  // -0.42857 -> -4
  // etc ...
  const dPadVal = Math.round(dPadAxis * 10)

  checkAction('padUp', dPadVal === -10, controllerIndex)
  checkAction('padDown', dPadVal === 1, controllerIndex)
  checkAction('padLeft', dPadVal === 7, controllerIndex)
  checkAction('padRight', dPadVal === -4, controllerIndex)
  checkAction('leftStickLeft', axisX < -0.5, controllerIndex)
  checkAction('leftStickRight', axisX > 0.5, controllerIndex)
  checkAction('leftStickUp', axisY < -0.5, controllerIndex)
  checkAction('leftStickDown', axisY > 0.5, controllerIndex)
  checkAction('mainAction', A.pressed, controllerIndex)
  checkAction('back', B.pressed, controllerIndex)
  checkAction('altAction', CDown.pressed, controllerIndex)
  checkAction('rightClick', Z.pressed, controllerIndex)
}
