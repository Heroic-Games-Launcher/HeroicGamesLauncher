import {
  AppSettings,
  GamepadActionStatus,
  RemappableGamepadAction,
  ValidGamepadAction
} from 'common/types'
import {
  checkGameCube,
  checkPS3Clone1,
  checkStandard,
  checkN64Clone1,
  checkGenius1,
  checkNintendo,
  checkWiiU,
  checkN64Switch
} from './gamepad_layouts'
import { VirtualKeyboardController } from './virtualKeyboard'
import {
  clearGamepadRowFocus,
  GAMEPAD_TAB_EVENT,
  getActiveSettingsScope,
  isTabSwitchingBlocked,
  moveFocusSequentially,
  moveSettingsFocus,
  moveSettingsFocusHorizontal,
  MODAL_SELECTOR
} from './settingsFocus'
import { DEFAULT_GAMEPAD_BUTTONS, getMappedButtonFrom } from './gamepadMapping'

const SCROLL_REPEAT_DELAY = 50

/*
 * For more documentation, check here https://github.com/Heroic-Games-Launcher/HeroicGamesLauncher/wiki/Gamepad-Navigation
 */

let controllerIsDisabled = false
let controllerEnabledInConsole = true
let currentController = -1
let connectedControllers = 0
let webviewHasFocus = false
let gamepadPassthrough = false
let lastGamepadActionAt = 0

const clearGamepadActive = () => {
  document.body.classList.remove('gamepad-active')
  clearGamepadRowFocus()
}

export const toggleWebviewFocus = (focused: boolean) => {
  webviewHasFocus = focused
  if (focused) clearGamepadActive()
}

export const setGamepadPassthrough = (enabled: boolean) => {
  gamepadPassthrough = enabled
}

export const isUsingGamepad = () => currentController !== -1
export const isGamepadConnected = () =>
  connectedControllers > 0 ||
  (typeof navigator !== 'undefined' &&
    Array.from(navigator.getGamepads()).some(Boolean))

export type NavigateDirection = 'up' | 'down' | 'left' | 'right'
type ScrollDirection = 'up' | 'down'

/**
 * High-level commands the host forwards to the focused store webview's
 * preload script (see `src/webviewPreload/index.ts`). The host keeps full
 * ownership of gamepad parsing — the guest only acts on these commands.
 */
export type WebviewCommand =
  | { type: 'navigate'; direction: NavigateDirection }
  | { type: 'scroll'; direction: ScrollDirection }
  | { type: 'click' }
  | { type: 'goBack' }
  | { type: 'goForward' }
  | { type: 'focusSearch' }
  | { type: 'enter' }
  | { type: 'exit' }

/**
 * Registered by `WebView/index.tsx` when a store webview mounts. Lets the
 * gamepad handler forward processed inputs to the guest and trigger host-side
 * actions: exit back to the host sidebar, or focus the URL bar. Note we never
 * move real focus into the webview (that would blur the host and kill gamepad
 * polling) — arming just sends an `enter` command via `send`.
 */
interface WebviewInputTarget {
  send: (cmd: WebviewCommand) => void
  exit: () => void
  focusUrlBar: () => void
}

let webviewTarget: WebviewInputTarget | null = null

export const setWebviewInputTarget = (target: WebviewInputTarget | null) => {
  webviewTarget = target
}

// Actions that can hand control to a store webview when it isn't driving yet.
const ENTER_WEBVIEW_ACTIONS: ValidGamepadAction[] = [
  'mainAction',
  'padUp',
  'padDown',
  'padLeft',
  'padRight',
  'leftStickUp',
  'leftStickDown',
  'leftStickLeft',
  'leftStickRight'
]

function isSidebarStoreLink(el: Element | null | undefined): boolean {
  const link = el?.closest<HTMLAnchorElement>('a.Sidebar__item')
  return !!link && (link.getAttribute('href')?.includes('/store/') ?? false)
}

/**
 * Decides whether a gamepad press on a store screen should hand control to the
 * webview (arming gamepad forwarding). Two ways in:
 *  - The user got here with the mouse and nothing host-focusable is focused
 *    (focus is on `<body>` or the `<webview>` itself) — any nav/select press
 *    enters. This covers the mouse→controller hand-off.
 *  - The user is on the sidebar "Stores" item/submenu and presses A — the
 *    explicit "re-enter" affordance after leaving with B.
 */
function shouldEnterWebview(action: ValidGamepadAction): boolean {
  if (!webviewTarget || webviewHasFocus) return false
  if (!ENTER_WEBVIEW_ACTIONS.includes(action)) return false
  const el = document.querySelector<HTMLElement>(':focus')
  if (!el || el === document.body || el.tagName === 'WEBVIEW') return true
  if (action === 'mainAction' && isSidebarStoreLink(el)) return true
  return false
}

function enterWebview() {
  if (!webviewTarget) return
  // Arm forwarding and tell the guest to show its cursor. We deliberately do
  // NOT focus the webview element — see `WebviewInputTarget` docs.
  webviewHasFocus = true
  webviewTarget.send({ type: 'enter' })
}

/**
 * Translates a `ValidGamepadAction` into a command for the focused webview.
 * Returns `false` for actions the host must keep handling itself (e.g.
 * `guide` toggles Console Mode in the host) so the caller can fall through.
 */
function handleWebviewAction(action: ValidGamepadAction): boolean {
  if (!webviewTarget) return false
  switch (action) {
    case 'guide':
      // Host keeps ownership of the guide button (Console Mode toggle).
      return false
    case 'rightClick':
      // X focuses the URL bar, which lives in the host's WebviewControls.
      webviewTarget.focusUrlBar()
      return true
    case 'back':
      // B leaves the webview and hands control back to the host sidebar.
      // Page history stays on L1/R1 (prevPage/nextPage).
      webviewTarget.exit()
      return true
    case 'mainAction':
    case 'enter':
      webviewTarget.send({ type: 'click' })
      return true
    case 'altAction':
      webviewTarget.send({ type: 'focusSearch' })
      return true
    case 'prevPage':
      webviewTarget.send({ type: 'goBack' })
      return true
    case 'nextPage':
      webviewTarget.send({ type: 'goForward' })
      return true
    case 'padUp':
    case 'leftStickUp':
      webviewTarget.send({ type: 'navigate', direction: 'up' })
      return true
    case 'padDown':
    case 'leftStickDown':
      webviewTarget.send({ type: 'navigate', direction: 'down' })
      return true
    case 'padLeft':
    case 'leftStickLeft':
      webviewTarget.send({ type: 'navigate', direction: 'left' })
      return true
    case 'padRight':
    case 'leftStickRight':
      webviewTarget.send({ type: 'navigate', direction: 'right' })
      return true
    case 'rightStickUp':
      webviewTarget.send({ type: 'scroll', direction: 'up' })
      return true
    case 'rightStickDown':
      webviewTarget.send({ type: 'scroll', direction: 'down' })
      return true
    default:
      // Other actions (esc, tab, shiftTab, keyboardClick,
      // rightStickLeft/Right) aren't relevant while a webview is focused.
      return true
  }
}

let actions: GamepadActionStatus

// user preferences, refreshed by `updateGamepadActions`
let stickDeadzone = 0.15
let buttonMapping: Partial<Record<RemappableGamepadAction, number | null>> = {}
let guideButtonDisabled = false

export const GAMEPAD_MAPPING_CHANGED_EVENT = 'gamepad-mapping-changed'

export type GamepadLayout =
  | 'standard'
  | 'nintendo'
  | 'gamecube'
  | 'ps3-clone'
  | 'n64-clone'
  | 'genius'
  | 'WiiU'
  | 'N64Switch'

// which button layout Heroic uses for a controller, based on the id reported by
// the browser (`... Vendor: 054c Product: 0ce6 ...` or `054c-0ce6-name`)
export const detectGamepadLayout = (id: string): GamepadLayout => {
  if (/gamecube|0337/i.test(id)) return 'gamecube'
  if (/2563.*0523/i.test(id)) return 'ps3-clone'
  if (/0079.*0006/i.test(id)) return 'n64-clone'
  if (/0583.*a009/i.test(id)) return 'genius'
  if (/057e.*(2006|2007|2009)/i.test(id)) return 'nintendo'
  if (/057e.*0330/i.test(id)) return 'WiiU'
  if (/057e.*2019/i.test(id)) return 'N64Switch'
  return 'standard'
}

// physical button currently bound to an action (user mapping over defaults)
export const getMappedButton = (action: RemappableGamepadAction) =>
  getMappedButtonFrom(buttonMapping, action)

export { DEFAULT_GAMEPAD_BUTTONS }

const NAVIGATION_ACTIONS: ValidGamepadAction[] = [
  'padUp',
  'padDown',
  'padLeft',
  'padRight',
  'leftStickUp',
  'leftStickDown',
  'leftStickLeft',
  'leftStickRight'
]

/**
 * Chromium scrolls a newly focused element into view, but it has no idea about
 * sticky headers, so focus can end up hidden behind them. The library and
 * settings items declare a `scroll-margin-block-start` and this call makes the
 * browser honour it after a d-pad/stick move.
 */
function scrollFocusedIntoView() {
  // two frames: the first lets Chromium apply the injected key event and move
  // focus, the second measures the final layout
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      const el = document.activeElement as HTMLElement | null
      if (!el || el === document.body || el.id === 'app') return
      // scroll the item container so its `scroll-margin` clears sticky chrome
      const target =
        el.closest<HTMLElement>('.gameCard, .gameListItem, .SettingRow') ?? el
      target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    })
  })
}

// called whenever we update the timings in the settings
export const updateGamepadActions = async () => {
  const settings = await window.api.requestAppSettings()

  stickDeadzone = settings.gamepadDeadzone ?? 0.15
  buttonMapping = settings.gamepadButtonMapping ?? {}
  guideButtonDisabled = settings.disableGuideButton ?? false

  window.dispatchEvent(new Event(GAMEPAD_MAPPING_CHANGED_EVENT))

  // input should be cloned to prevent variables from being re-used
  // across different controller indexes
  const basicGamepadInputRepeat = {
    triggeredAt: {},
    repeatDelay: settings.gamepadRepeatDelay,
    activationDelay: settings.gamepadInitialRepeatDelay
  }

  // store the status and metadata for each action
  // triggeredAt is a hash with controllerIndex as keys and a timestamp or 0 (inactive)
  // this keeps track of the moment a button/trigger/stick is activated
  // we use this to know when to fire events
  actions = {
    padUp: structuredClone(basicGamepadInputRepeat),
    padDown: structuredClone(basicGamepadInputRepeat),
    padLeft: structuredClone(basicGamepadInputRepeat),
    padRight: structuredClone(basicGamepadInputRepeat),
    leftStickUp: structuredClone(basicGamepadInputRepeat),
    leftStickDown: structuredClone(basicGamepadInputRepeat),
    leftStickLeft: structuredClone(basicGamepadInputRepeat),
    leftStickRight: structuredClone(basicGamepadInputRepeat),
    rightStickUp: { triggeredAt: {}, repeatDelay: SCROLL_REPEAT_DELAY },
    rightStickDown: { triggeredAt: {}, repeatDelay: SCROLL_REPEAT_DELAY },
    rightStickLeft: { triggeredAt: {}, repeatDelay: SCROLL_REPEAT_DELAY },
    rightStickRight: { triggeredAt: {}, repeatDelay: SCROLL_REPEAT_DELAY },
    mainAction: { triggeredAt: {}, repeatDelay: false },
    back: { triggeredAt: {}, repeatDelay: false },
    altAction: { triggeredAt: {}, repeatDelay: false },
    rightClick: { triggeredAt: {}, repeatDelay: false },
    prevPage: { triggeredAt: {}, repeatDelay: false },
    nextPage: { triggeredAt: {}, repeatDelay: false },
    prevTab: { triggeredAt: {}, repeatDelay: false },
    nextTab: { triggeredAt: {}, repeatDelay: false },
    esc: { triggeredAt: {}, repeatDelay: false },
    tab: { triggeredAt: {}, repeatDelay: false },
    shiftTab: { triggeredAt: {}, repeatDelay: false },
    keyboardClick: { triggeredAt: {}, repeatDelay: false },
    enter: { triggeredAt: {}, repeatDelay: false },
    guide: { triggeredAt: {}, repeatDelay: false }
  }
}

export const initGamepad = () => {
  window.api
    .requestAppSettings()
    .then((settings: AppSettings) => {
      controllerIsDisabled = settings.disableController || false
      controllerEnabledInConsole =
        settings.enableControllerInConsoleMode ?? true
    })
    .catch(() => {})

  // store the current controllers
  let controllers: number[] = []
  let isPolling = false

  // Chromium does not always replay `gamepadconnected` for pads that were
  // already connected when the renderer started, so seed the list from the
  // snapshot rather than waiting for an event that may never come.
  for (const gamepad of navigator.getGamepads()) {
    if (gamepad) controllers.push(gamepad.index)
  }
  connectedControllers = controllers.length
  isPolling = controllers.length > 0
  if (isPolling) requestAnimationFrame(updateStatus)

  void updateGamepadActions()

  // check if an action should be triggered
  function checkAction(
    action: ValidGamepadAction,
    pressed: boolean,
    controllerIndex: number
  ) {
    if (!actions) return
    if (isControllerNavDisabled() || gamepadPassthrough) return

    if (!document.hasFocus()) {
      // ignore gamepad events if Heroic is not the focused app
      //
      // the browser still detects the gamepad interactions even
      // if the screen is not focused when playing a game.
      //
      // `document.hasFocus()` (instead of a `window.blur` flag) is
      // intentional: focusing a store <webview> fires `blur` on the host but
      // the window still owns focus, and a blur flag would disable the pad.
      return
    }

    const data = actions[action]
    const triggeredAt = data.triggeredAt[controllerIndex]

    if (!pressed) {
      // set 0 if not pressed (means inactive button)
      data.triggeredAt[controllerIndex] = 0
      data.hasRepeated = false
      return
    }

    const now = new Date().getTime()
    const wasActive = triggeredAt !== 0

    let shouldRepeat = false
    if (wasActive && data.repeatDelay) {
      // base delay is just the repeat
      let totalDelay = data.repeatDelay
      // if input hasn't repeated and we want to consider activation delay,
      // add in that time to total delay if present
      if (!data.hasRepeated) totalDelay += data.activationDelay || 0

      // it it was active, check if the action should be repeated
      if (now - triggeredAt > totalDelay) {
        shouldRepeat = true
        // should no longer consider activation delay
        data.hasRepeated = true
      }
    }

    if (!wasActive || shouldRepeat) {
      // console.log(`Action: ${action}`)

      // update timestamps for repeaters
      data.triggeredAt[controllerIndex] = now

      emitControllerEvent(controllerIndex)
      // Lets CSS draw focus rings for programmatic focus, which does not
      // necessarily match `:focus-visible`.
      document.body.classList.add('gamepad-active')
      lastGamepadActionAt = now
      const el = currentElement()

      // Guide / PS button toggles Console Mode. Many OSes (Steam, Game Bar)
      // intercept it, so the sidebar entry is the reliable fallback.
      // The shortcut can be turned off in Settings → Gamepad.
      if (action === 'guide') {
        if (guideButtonDisabled) return
        if (document.body.classList.contains('console-launching')) return
        const inConsole = window.location.hash.startsWith('#/console')
        window.location.hash = inConsole ? '#/' : '#/console'
        return
      }

      // Back must not leave Console Mode
      if (
        action === 'back' &&
        window.location.hash.startsWith('#/console') &&
        document.body.classList.contains('console-ignore-back')
      ) {
        return
      }

      // Store screens: the mounted webview is the gamepad target. Hand control
      // to it on a mouse→controller hand-off or the explicit A-to-enter from
      // the sidebar; once it's driving, forward processed inputs to the guest
      // preload (`src/webviewPreload/index.ts`) instead of host DOM navigation.
      // `guide` stays host-side (Console Mode).
      if (shouldEnterWebview(action)) {
        if (action === 'mainAction' && isSidebarStoreLink(currentElement())) {
          // Let the sidebar link switch store first, then enter once it settled.
          setTimeout(enterWebview, 150)
        } else {
          enterWebview()
          return
        }
      } else if (webviewHasFocus && handleWebviewAction(action)) {
        return
      }

      // L2/R2 switch tabs. Console Mode owns R2 for sort/quit, so never take
      // those presses there.
      if (action === 'prevTab' || action === 'nextTab') {
        if (isTabSwitchingBlocked()) return
        window.dispatchEvent(
          new CustomEvent(GAMEPAD_TAB_EVENT, {
            detail: { direction: action === 'nextTab' ? 1 : -1 }
          })
        )
        return
      }

      // check special cases for the different actions, more details on the wiki
      switch (action) {
        case 'mainAction':
          if (shouldSimulateClick()) {
            // selects open on Enter, which also works when the window is
            // zoomed (a synthetic mouse click uses unzoomed coordinates)
            action = 'enter'
          } else if (isGameCard()) {
            action = 'mainAction'
          } else if (VirtualKeyboardController.isButtonFocused()) {
            action = 'keyboardClick'
          } else if (isTextInput()) {
            // open virtual keyboard if focusing a text input
            VirtualKeyboardController.initOrFocus()
            return
          } else if (isMuiSlider()) {
            // clicking a slider toggles it's focus
            action = 'tab'
          }
          break
        case 'back':
          if (VirtualKeyboardController.isActive()) {
            // closes the keyboard if present
            VirtualKeyboardController.destroy()
            return
          } else if (insideDialog()) {
            closeDialog()
            return
          } else if (insideDropdown()) {
            closeDropdown()
            return
          } else if (isSelect()) {
            // closes the select dropdown and re-focus element
            el?.blur()
            el?.focus()
            return
          } else if (isInMuiPopover()) {
            action = 'tab'
          } else if (isContextMenu()) {
            action = 'rightClick'
          } else if (insideMuiSlider()) {
            action = 'shiftTab'
          }
          break
        case 'altAction':
          if (isGameCard()) {
            // launch game on pressing Y
            if (playable()) playGame()
            else installGame()
          } else if (VirtualKeyboardController.isActive()) {
            VirtualKeyboardController.space()
            return
          }
          break
        case 'rightClick':
          if (VirtualKeyboardController.isActive()) {
            VirtualKeyboardController.backspace()
            return
          }
          break
        case 'padLeft':
        case 'padRight':
        case 'padUp':
        case 'padDown':
        case 'leftStickDown':
        case 'leftStickLeft':
        case 'leftStickRight':
        case 'leftStickUp':
          if (!el) {
            // if we are not focusing anything, grab focus or we are stuck unable to move around
            document.getElementById('app')?.focus()
          } else {
            switch (action) {
              case 'padLeft':
              case 'leftStickLeft':
                if (isSettingsRow() && moveSettingsFocusHorizontal(-1)) return
                break
              case 'padRight':
              case 'leftStickRight':
                if (isSettingsRow() && moveSettingsFocusHorizontal(1)) return
                break
              case 'padDown':
              case 'leftStickDown':
                if (moveVerticalFocus(1)) return
                // MUI Selects open on arrow down, which is usually not your intention
                // when navigating down with the stick, so we change the action to tab
                if (isMuiSelect()) {
                  action = 'tab'
                }
                if (isMuiDialogCloseButton()) {
                  action = 'tab'
                }
                break
              case 'padUp':
              case 'leftStickUp':
                if (moveVerticalFocus(-1)) return
                if (isMuiSelect()) {
                  action = 'shiftTab'
                }
                break
            }
          }
          break
      }

      // Console Mode dialogs handle A themselves (see ConfirmDialog /
      // InstallOverlay); clicking the focused button here too would run the
      // action twice.
      if (
        action === 'mainAction' &&
        document.body.classList.contains('console-modal-open')
      ) {
        return
      }

      if (action === 'mainAction') {
        currentElement()?.click()
      } else if (action === 'keyboardClick') {
        // we have to do this for the keyboard because:
        // simulated clicks break when zoomed in
        // normal `.click()` calls don't work because the buttons are divs
        const button = currentElement()
        const buttonCode = button?.dataset.skbtn
        if (buttonCode) VirtualKeyboardController.typeCharacter(buttonCode)
      } else {
        // we have to tell Electron to simulate key presses
        // so the spatial navigation works
        if (action !== 'rightClick') {
          void window.api.gamepadAction({ action }).then(() => {
            if (NAVIGATION_ACTIONS.includes(action)) scrollFocusedIntoView()
          })
        } else {
          const data = metadata()
          if (data) {
            void window.api.gamepadAction({ action, metadata: data })
          } else {
            console.error(
              'Got controller action that requires metadata, but we have no metadata'
            )
          }
        }
      }
    }
  }

  const currentElement = () => {
    // `<body>` can't be a focus target, so `:focus` would return null there.
    // Reading `activeElement` keeps the "nothing focused" state explicit.
    const el = document.activeElement as HTMLElement | null
    if (!el || el === document.body || el === document.documentElement) return

    // `#app` is only focused to give spatial navigation a starting point
    if (el.id === 'app') return

    // we can't call `click` in svg elements, so we use its parent
    if (el.tagName === 'svg') return el.parentElement

    return el
  }

  const shouldSimulateClick = () => isSelect() || isMuiSelect()
  function isSelect() {
    const el = currentElement()
    if (!el) return false

    return el.tagName === 'SELECT'
  }

  function isTextInput() {
    const el = currentElement()
    if (!el) return false

    return el.tagName === 'INPUT' && (el as HTMLInputElement).type === 'text'
  }

  function isGameCard() {
    const el = currentElement()
    if (!el) return false

    const parent = el.parentElement
    if (!parent) return false

    return parent.classList.contains('gameCard')
  }

  function isContextMenu() {
    const el = currentElement()
    if (!el) return false

    const parent = el.parentElement
    if (!parent) return false

    return parent.classList.contains('MuiMenu-list')
  }

  function isMuiSelect() {
    const el = currentElement()
    if (!el) return false

    return el.classList.contains('MuiSelect-select')
  }

  // this is for if we're hovering above a MUISlider
  function isMuiSlider() {
    const el = currentElement()

    if (!el) return false

    return el.classList.contains('MuiSlider-root')
  }

  // this function is if slider stole focus and user is now
  // iterating through slider
  function insideMuiSlider() {
    const el = currentElement()

    if (!el) return false
    if (el.classList.contains('MuiSlider-thumb')) return true

    const parent = el.parentElement
    if (!parent) return false

    if (parent.classList.contains('MuiSlider-thumb')) return true

    return false
  }

  /**
   * Settings is a vertical form whose content sits far to the right of the
   * sidebar, so spatial navigation prefers the sidebar when moving down. Walk
   * the focus order instead, except where the arrow keys belong to the control.
   */
  function isSettingsRow() {
    const el = currentElement()
    if (!el || !el.closest('.Settings, .settingsDialogContent')) return false

    // An empty search field must not become a dead end: Down enters the
    // active panel, Up leaves it to the spatial navigation. With a query the
    // suggestions own the arrows.
    if (el.closest('.settingsSearchRow')) {
      return el.tagName === 'INPUT' && (el as HTMLInputElement).value === ''
    }

    // Nav and the tab bar keep their own/spatial navigation; only the active
    // settings pane should walk the form sequentially.
    if (
      el.closest('.settingsNav, .settingsSidebar') ||
      el.closest('[role="tablist"]')
    ) {
      return false
    }

    const scope = getActiveSettingsScope()
    if (!scope || !scope.contains(el)) return false

    // Multi-line fields and sliders keep the arrow keys. Single-line text
    // fields navigate vertically: up/down only moves the caret there, which
    // left fields like the Legendary binary path as dead ends.
    if (el.tagName === 'TEXTAREA') return false
    if (el.tagName === 'INPUT' && (el as HTMLInputElement).type === 'range') {
      return false
    }

    return !insideMuiSlider()
  }

  /**
   * Vertical focus step for the settings form and for MUI sliders. Returns
   * true when the press belongs to the focus order (whether or not it moved)
   * so the caller does not send the arrow key to the control.
   */
  function moveVerticalFocus(direction: 1 | -1): boolean {
    const onSlider = insideMuiSlider()
    if (!onSlider && !isSettingsRow()) return false

    if (moveSettingsFocus(direction)) {
      scrollFocusedIntoView()
      return true
    }
    if (!onSlider) return false

    // A slider outside the settings (the Discounts price and rating filters)
    // has no pane to walk and the arrow keys belong to the slider: keep the
    // sequential focus move, or the value changes and the focus stays trapped.
    if (moveFocusSequentially(direction)) scrollFocusedIntoView()
    return true
  }

  function isMuiDialogCloseButton() {
    const el = currentElement()
    if (!el) return false

    const isIconButton = el.classList.contains('MuiIconButton-root')
    if (!isIconButton) return false

    const parent = el.parentElement
    if (!parent) return false
    return parent.classList.contains('MuiDialog-paper')
  }

  function isInMuiPopover() {
    const el = currentElement()
    if (!el) return false

    return !!el.closest('.MuiPopover-root')
  }

  function playable() {
    const el = currentElement()
    if (!el) return false

    const parent = el.parentElement
    if (!parent) return false

    const classes = parent.classList
    const isGameCard =
      classes.contains('gameCard') || classes.contains('gameListItem')
    const isInstalled = classes.contains('installed')
    return isGameCard && isInstalled
  }

  function playGame() {
    const el = currentElement()
    if (!el) return false

    const parent = el.parentElement
    if (!parent) return false

    const playButton = parent.querySelector<HTMLButtonElement>('.playIcon')
    if (playButton) playButton.click()

    return true
  }

  function installGame() {
    const el = currentElement()
    if (!el) return false

    const parent = el.parentElement
    if (!parent) return false

    const installButton = parent.querySelector<HTMLButtonElement>('.downIcon')
    if (installButton) installButton.click()

    return true
  }

  function insideDialog() {
    const el = currentElement()
    if (!el) return false

    return !!el.closest('.MuiDialog-root')
  }

  function closeDialog() {
    const el = currentElement()
    if (!el) return false

    const dialog = el.closest('.MuiDialog-root')
    if (!dialog) return false

    const closeButton = dialog.querySelector<HTMLButtonElement>(
      '[aria-label="close"]'
    )
    if (!closeButton) return false

    closeButton.click()

    return true
  }

  function insideDropdown() {
    const el = currentElement()
    if (!el) return false

    return !!el.closest('.dropdown')
  }

  function closeDropdown() {
    const el = currentElement()
    if (!el) return false

    const dropdown = el.closest('.dropdownContainer')
    if (!dropdown) return false

    const closeButton =
      dropdown.querySelector<HTMLButtonElement>('.dropdownButton')
    if (!closeButton) return false

    // close selection, return focus to button
    closeButton.click()
    closeButton.focus()

    return true
  }

  function metadata() {
    const el = currentElement()
    if (el) {
      const rect = el.getBoundingClientRect()
      return {
        elementTag: el.tagName,
        x: Math.round(rect.x + rect.width / 2),
        y: Math.round(rect.y + rect.height / 2)
      }
    } else {
      return undefined
    }
  }

  /**
   * Returns true, if the vendor ID is from valve, else false.
   *
   * @param gamepad
   */
  function isValveGamepad(gamepad: Gamepad | null) {
    // Chromium formats ids differently per platform
    // ("... Vendor: 28de ..." on Windows, "28de-11ff-name" on macOS)
    return !!gamepad && /28de/i.test(gamepad.id)
  }

  /**
   * Returns gamepads that are from valve
   * - virtual gamepads through Steam Input
   * - real gamepads like Steam Deck or Steam Controller
   *
   * @param gamepads
   */
  function filterValveGamepads(gamepads: (Gamepad | null)[]) {
    return gamepads.filter(isValveGamepad)
  }

  /**
   * Returns true, if the gamepad is masked through Steam Input.
   * Checks if the timestamp of the gamepad is nearly identical of one of the valve gamepads.
   * There is a threshold of 10, because the timestamps differ from time to time.
   *
   * Attention: Without filtering masked gamepads, you have 2 button presses at the same time.
   *
   * @param valveGamepads
   * @param gamepad
   */
  function isMaskedGamepad(
    valveGamepads: (Gamepad | null)[],
    gamepad: Gamepad
  ) {
    return valveGamepads.find(
      (valveGamepad) =>
        valveGamepad &&
        Math.abs(valveGamepad.timestamp - gamepad.timestamp) <= 10
    )
  }

  function isValidGamepad(gamepads: (Gamepad | null)[], gamepad: Gamepad) {
    const valveGamepads = filterValveGamepads(gamepads)
    return isValveGamepad(gamepad) || !isMaskedGamepad(valveGamepads, gamepad)
  }

  // Per axis/controller latch so sticks engage and release with different
  // thresholds. Without it a worn stick parked near the threshold repeats the
  // same direction every frame.
  const STICK_ENGAGE_OFFSET = 0.35
  const STICK_RELEASE_OFFSET = 0.15
  const activeAxes = new Map<string, boolean>()

  function withStickHysteresis(
    axes: readonly number[],
    controllerIndex: number
  ) {
    return axes.map((value, axisIndex) => {
      // only the analog stick axes are normalised; d-pad axes (4+) must keep
      // their raw values because the clone layouts read exact positions
      if (axisIndex > 3) return value

      const key = `${controllerIndex}:${axisIndex}`
      const isActive = activeAxes.get(key) ?? false
      const threshold = isActive
        ? stickDeadzone + STICK_RELEASE_OFFSET
        : stickDeadzone + STICK_ENGAGE_OFFSET
      const nextActive = Math.abs(value) > threshold
      activeAxes.set(key, nextActive)

      // the layouts only compare against a fixed threshold, so a pressed axis
      // is reported as fully tilted
      return nextActive ? Math.sign(value) : 0
    })
  }

  // check all the buttons and axes every frame if gamepads are connected
  function updateStatus() {
    const gamepads = navigator.getGamepads()

    controllers.forEach((index) => {
      const controller = gamepads[index]
      if (!controller || !isValidGamepad(gamepads, controller)) return

      // logState(index)

      const buttons = controller.buttons
      const axes = withStickHysteresis(controller.axes, index)
      try {
        switch (detectGamepadLayout(controller.id)) {
          case 'gamecube':
            checkGameCube(buttons, axes, index, checkAction)
            break
          case 'ps3-clone':
            checkPS3Clone1(buttons, axes, index, checkAction)
            break
          case 'n64-clone':
            checkN64Clone1(buttons, axes, index, checkAction)
            break
          case 'genius':
            checkGenius1(buttons, axes, index, checkAction)
            break
          case 'nintendo':
            checkNintendo(buttons, axes, index, checkAction, buttonMapping)
            break
          case 'WiiU':
            checkWiiU(buttons, axes, index, checkAction)
            break
          case 'N64Switch':
            checkN64Switch(buttons, axes, index, checkAction)
            break
          default:
            // most controllers follow the standard mapping and, if not exact,
            // it still covers the left stick and the main 2 buttons
            checkStandard(buttons, axes, index, checkAction, buttonMapping)
        }
      } catch (error) {
        console.log('Gamepad error:', error)
      }
    })

    isPolling = controllers.length > 0
    if (isPolling) requestAnimationFrame(updateStatus)
  }

  // function logState(index: number) {
  //   const controller = navigator.getGamepads()[index]
  //   if (!controller) return

  //   const buttons = controller.buttons
  //   const axes = controller.axes

  //   for (const button in buttons) {
  //     if (buttons[button].pressed)
  //       console.log(`button ${button} pressed ${buttons[button].value}`)
  //   }
  //   for (const axis in axes) {
  //     if (axes[axis] < -0.2 && axes[axis] >= -1)
  //       console.log(`axis ${axis} activated negative`)
  //     if (axes[axis] > 0.2 && axes[axis] <= 1)
  //       console.log(`axis ${axis} activated positive`)
  //   }
  // }

  function connecthandler(e: GamepadEvent) {
    console.log('controller connected event')
    console.log(e)
    // Ignore Logitech's G29 Driving Force Racing Wheel
    if (e.gamepad.id.match(/046d.*c24f/i)) {
      return
    }
    addgamepad(e.gamepad)
  }

  function addgamepad(gamepad: Gamepad) {
    console.log(`Gamepad added: ${JSON.stringify(gamepad.id)}`)
    if (!controllers.includes(gamepad.index)) controllers.push(gamepad.index)
    connectedControllers = controllers.length
    if (!isPolling) {
      isPolling = true
      requestAnimationFrame(updateStatus)
    }
  }

  function disconnecthandler(e: GamepadEvent) {
    removegamepad(e.gamepad)
  }

  function removegamepad(gamepad: Gamepad) {
    console.log(`Gamepad removed: ${gamepad.id}`)

    // remove disconnected controller
    controllers = controllers.filter((idx) => idx !== gamepad.index)
    connectedControllers = controllers.length

    // if controller was the current controller, reset, emit and drop the
    // controller focus styling even when another pad is still connected
    if (gamepad.index === currentController) {
      clearGamepadActive()
      emitControllerEvent(-1)
    }

    if (!controllers.length) clearGamepadActive()
  }

  const onKeyboardInput = () => {
    // Ignore the synthetic keys Heroic sends right after a controller press.
    if (Date.now() - lastGamepadActionAt > 500) clearGamepadActive()
  }

  const onModalFocus = (event: FocusEvent) => {
    const target = event.target as HTMLElement | null
    if (
      target?.closest(MODAL_SELECTOR) &&
      !target.closest('.settingsDialogContent')
    ) {
      clearGamepadActive()
    }
  }

  window.addEventListener('blur', clearGamepadActive)
  window.addEventListener('keydown', onKeyboardInput, true)
  document.addEventListener('focusin', onModalFocus, true)

  function dispatchControllerEvent(id: string) {
    const controllerEvent = new CustomEvent('controller-changed', {
      detail: {
        controllerId: id
      }
    })

    window.dispatchEvent(controllerEvent)
  }

  function emitControllerEvent(controllerIndex: number) {
    // don't emit a change if it didn't change
    if (currentController === controllerIndex) {
      return
    }

    // if disconnected event
    if (controllerIndex === -1) {
      currentController = controllerIndex
      dispatchControllerEvent('')
      return
    }

    // if not disconnected event, look for id
    const gamepads = navigator.getGamepads()
    const gamepad = gamepads[controllerIndex]
    if (!gamepad) {
      return
    }

    currentController = controllerIndex
    dispatchControllerEvent(gamepad.id)

    window.addEventListener(
      'mousemove',
      () => {
        currentController = -1
        clearGamepadActive()
        dispatchControllerEvent('')
      },
      { once: true }
    )
  }

  window.addEventListener('gamepadconnected', connecthandler)
  window.addEventListener('gamepaddisconnected', disconnecthandler)

  window.addEventListener('pointerdown', clearGamepadActive, true)
}

// True when controller nav is blocked
export const isControllerNavDisabled = () => {
  const inConsoleMode = window.location.hash.startsWith('#/console')
  return controllerIsDisabled && !(controllerEnabledInConsole && inConsoleMode)
}

// Entry combo follows the override setting
export const isConsoleEntryDisabled = () =>
  controllerIsDisabled && !controllerEnabledInConsole

export const setControllerEnabledInConsole = (value: boolean) => {
  controllerEnabledInConsole = value
}

export const toggleControllerIsDisabled = (value: boolean | undefined) => {
  if (value !== undefined) {
    controllerIsDisabled = value
  } else {
    controllerIsDisabled = !controllerIsDisabled
  }
}
