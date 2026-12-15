import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState
} from 'react'

import {
  ConsoleGamepadHandler,
  isControllerNavDisabled,
  isValidGamepad,
  pushConsoleGamepadHandler
} from 'frontend/helpers/gamepad'
import { detectControllerLayout, type ControllerLayout } from './controller'

function isPressed(btn: GamepadButton | undefined) {
  return !!btn && (btn.pressed || btn.value > 0.5)
}

function gamepadInputEnabled() {
  return !isControllerNavDisabled() && document.hasFocus()
}

function getValidGamepads(): Gamepad[] {
  const gamepads = navigator.getGamepads()
  return Array.from(gamepads).filter(
    (gp): gp is Gamepad => !!gp && isValidGamepad(gamepads, gp)
  )
}

export function useConsoleGamepadHandler(
  handler: ConsoleGamepadHandler,
  enabled = true
) {
  const handlerRef = useRef(handler)
  handlerRef.current = handler

  useEffect(() => {
    if (!enabled) return
    return pushConsoleGamepadHandler((action) => handlerRef.current(action))
  }, [enabled])
}

export function useGamepadButtonHold(
  buttonIndex: number,
  onChange: (held: boolean) => void,
  enabled = true
) {
  const handlerRef = useRef(onChange)
  handlerRef.current = onChange

  useEffect(() => {
    if (!enabled) return
    let held = getValidGamepads().some((gp) =>
      isPressed(gp.buttons[buttonIndex])
    )
    let raf = 0
    const tick = () => {
      let anyHeld = false
      if (gamepadInputEnabled()) {
        for (const gp of getValidGamepads()) {
          if (isPressed(gp.buttons[buttonIndex])) {
            anyHeld = true
            break
          }
        }
      }
      if (anyHeld !== held) {
        held = anyHeld
        handlerRef.current(anyHeld)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [buttonIndex, enabled])
}

export function useGamepadComboHold(
  buttonIndices: number[],
  onChange: (held: boolean) => void,
  enabled = true,
  isBlocked: () => boolean = isControllerNavDisabled
) {
  const handlerRef = useRef(onChange)
  handlerRef.current = onChange

  const comboKey = buttonIndices.join(',')

  useEffect(() => {
    if (!enabled) return
    const indices = comboKey.split(',').map(Number)
    const comboPressed = (gp: Gamepad) =>
      indices.every((i) => isPressed(gp.buttons[i]))
    const anyComboHeld = () =>
      !isBlocked() && getValidGamepads().some((gp) => comboPressed(gp))
    let held = anyComboHeld()
    let raf = 0
    const tick = () => {
      const anyHeld = anyComboHeld()
      if (anyHeld !== held) {
        held = anyHeld
        handlerRef.current(anyHeld)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [comboKey, enabled, isBlocked])
}

export function isGamepadButtonHeld(buttonIndex: number) {
  if (isControllerNavDisabled()) return false
  return getValidGamepads().some((gp) => isPressed(gp.buttons[buttonIndex]))
}

export function useGamepadInfo() {
  const [connected, setConnected] = useState(false)
  const [layout, setLayout] = useState<ControllerLayout>('xbox')

  useEffect(() => {
    const refresh = () => {
      const first = getValidGamepads()[0]
      setConnected(!!first)
      if (first) setLayout(detectControllerLayout(first.id))
    }
    refresh()
    window.addEventListener('gamepadconnected', refresh)
    window.addEventListener('gamepaddisconnected', refresh)
    return () => {
      window.removeEventListener('gamepadconnected', refresh)
      window.removeEventListener('gamepaddisconnected', refresh)
    }
  }, [])

  return { connected, layout }
}

const CONSOLE_CARD_MIN_WIDTH = 160
const CONSOLE_CARD_MAX_WIDTH = 220
const CONSOLE_CARD_VW_RATIO = 0.13
const CONSOLE_GAP_MIN = 14
const CONSOLE_GAP_MAX = 28
const CONSOLE_GAP_VW_RATIO = 0.014
const CONSOLE_CARD_ASPECT_RATIO = 4 / 3
const CONSOLE_SCROLLER_HORIZONTAL_PADDING = 64

export function computeConsoleGridLayout(
  scrollerWidth: number,
  viewportWidth: number
) {
  const cardWidth = Math.min(
    CONSOLE_CARD_MAX_WIDTH,
    Math.max(CONSOLE_CARD_MIN_WIDTH, viewportWidth * CONSOLE_CARD_VW_RATIO)
  )
  const gap = Math.min(
    CONSOLE_GAP_MAX,
    Math.max(CONSOLE_GAP_MIN, viewportWidth * CONSOLE_GAP_VW_RATIO)
  )
  const innerWidth = Math.max(
    0,
    scrollerWidth - CONSOLE_SCROLLER_HORIZONTAL_PADDING
  )
  const columns =
    innerWidth > 0
      ? Math.max(1, Math.floor((innerWidth + gap) / (cardWidth + gap)))
      : 1
  const rowHeight = Math.round(cardWidth * CONSOLE_CARD_ASPECT_RATIO)
  return { columns, rowHeight, gap }
}

export function useConsoleGridLayout(scrollerElement: HTMLElement | null) {
  const [layout, setLayout] = useState(() =>
    computeConsoleGridLayout(
      typeof window !== 'undefined' ? window.innerWidth : 0,
      typeof window !== 'undefined' ? window.innerWidth : 0
    )
  )

  useLayoutEffect(() => {
    const compute = () => {
      const scrollerWidth =
        scrollerElement?.clientWidth ?? window.innerWidth ?? 0
      const viewportWidth = window.innerWidth ?? scrollerWidth
      const next = computeConsoleGridLayout(scrollerWidth, viewportWidth)
      setLayout((prev) =>
        prev.columns === next.columns &&
        prev.rowHeight === next.rowHeight &&
        prev.gap === next.gap
          ? prev
          : next
      )
    }

    compute()
    window.addEventListener('resize', compute)

    if (!scrollerElement || typeof ResizeObserver === 'undefined') {
      return () => window.removeEventListener('resize', compute)
    }

    const observer = new ResizeObserver(compute)
    observer.observe(scrollerElement)

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', compute)
    }
  }, [scrollerElement])

  return layout
}

export function useCancelOnHold({
  active,
  holdMs,
  onCancel
}: {
  active: boolean
  holdMs: number
  onCancel: () => void
}) {
  const [holdStart, setHoldStart] = useState<number | null>(null)
  const onCancelRef = useRef(onCancel)
  onCancelRef.current = onCancel

  const startHold = useCallback(() => {
    setHoldStart((v) => v ?? Date.now())
  }, [])
  const stopHold = useCallback(() => setHoldStart(null), [])

  useEffect(() => {
    if (!active) setHoldStart(null)
  }, [active])

  useEffect(() => {
    if (holdStart == null || !active) return
    const t = window.setTimeout(() => {
      onCancelRef.current()
      setHoldStart(null)
    }, holdMs)
    return () => window.clearTimeout(t)
  }, [holdStart, active, holdMs])

  return { holdStart, startHold, stopHold }
}
