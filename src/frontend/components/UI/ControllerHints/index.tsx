import { useContext, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import ContextProvider from 'frontend/state/ContextProvider'
import {
  detectGamepadLayout,
  GAMEPAD_MAPPING_CHANGED_EVENT,
  getMappedButton
} from 'frontend/helpers/gamepad'
import {
  GAMEPAD_TABLIST_EVENT,
  hasSwitchableTablist
} from 'frontend/helpers/settingsFocus'

import './index.css'

// glyphs exist for buttons 0-11 only
const readBoundButtons = () => ({
  main: getMappedButton('mainAction'),
  back: getMappedButton('back'),
  context: getMappedButton('rightClick'),
  alt: getMappedButton('altAction'),
  prev: getMappedButton('prevPage'),
  next: getMappedButton('nextPage'),
  prevTab: getMappedButton('prevTab'),
  nextTab: getMappedButton('nextTab')
})

function ButtonGlyph({ index }: { index: number | null }) {
  if (index === null || index > 11) return null
  return <i className="buttonImage" data-button={index} />
}

export default function ControllerHints() {
  const { activeController } = useContext(ContextProvider)
  const [layout, setLayout] = useState('steam-deck') // default to steam deck icons
  const [mainActionHint, setMainActionHint] = useState('') // A / Cross
  const [altActionHint, setAltActionHint] = useState('') // X / Square
  const [altActionHint2, setAltActionHint2] = useState('') // Y / Triangle
  const [backActionHint, setBackActionHint] = useState('') // B / Circle
  const [backActionFallback, setBackActionFallback] = useState('')
  const [prevPageHint, setPrevPageHint] = useState('') // L1 / LB
  const [nextPageHint, setNextPageHint] = useState('') // R1 / RB
  const [moveHint, setMoveHint] = useState('')
  const [scrollHint, setScrollHint] = useState('')
  const [hasTablist, setHasTablist] = useState(false)

  const location = useLocation()
  const { t } = useTranslation()
  const [boundButtons, setBoundButtons] = useState(readBoundButtons)

  useEffect(() => {
    const refresh = () => setBoundButtons(readBoundButtons())
    window.addEventListener(GAMEPAD_MAPPING_CHANGED_EVENT, refresh)
    return () => {
      window.removeEventListener(GAMEPAD_MAPPING_CHANGED_EVENT, refresh)
    }
  }, [])

  useEffect(() => {
    const refresh = () => setHasTablist(hasSwitchableTablist())
    refresh()
    window.addEventListener(GAMEPAD_TABLIST_EVENT, refresh)
    return () => {
      window.removeEventListener(GAMEPAD_TABLIST_EVENT, refresh)
    }
  }, [])
  const inWebview =
    location.pathname.startsWith('/store/') ||
    location.pathname.startsWith('/loginweb/') ||
    location.pathname === '/wiki' ||
    location.pathname.startsWith('/store-page')

  // set hints for an element
  const setHintsFor = (target: HTMLElement) => {
    const classes = target.classList

    let main = t('controller.hints.select', 'Select')
    let alt = ''
    let alt2 = ''
    let back = ''

    const card = target.closest('.gameCard')
    const list = target.closest('.gameListItem')
    const installDialog = target.closest('.InstallModal__dialog')

    if (card || list) {
      // focusing a card/list item or an icon inside a card/list item
      alt = t('controller.hints.options', 'Options')
      if (classes.contains('updateIcon')) {
        main = t('controller.hints.update_game', 'Update game')
      } else if (classes.contains('settingsIcon')) {
        main = t('controller.hints.game_settings', 'Game settings')
      } else if (classes.contains('playIcon')) {
        main = t('controller.hints.play_game', 'Play game')
      } else if (classes.contains('downIcon')) {
        main = t('controller.hints.install_game', 'Install game')
      } else if (
        card?.classList.contains('installed') ||
        list?.classList.contains('installed')
      ) {
        main = t('controller.hints.game_details', 'Game details')
        alt2 = t('controller.hints.play_game', 'Play game')
      } else {
        main = t('controller.hints.game_details', 'Game details')
        alt2 = t('controller.hints.install_game', 'Install game')
      }
    } else if (target.closest('.ToggleSwitch')) {
      main = t('controller.hints.toggle', 'Toggle')
    } else if (target.id === 'search') {
      // focusing the search bar
      main = t(
        'controller.hints.open_virtual_keyboard',
        'Open virtual keyboard'
      )
    } else if (target.closest('.contextMenu')) {
      // focusing a context menu on a card or list item
      main = t('controller.hints.select', 'Select')
      back = t('controller.hints.back', 'Back')
      alt = t('controller.hints.close_options', 'Close options')
    } else if (classes.contains('hg-button')) {
      // focusing a virtual keyboard element
      main = t('controller.hints.select', 'Select')
      back = t('controller.hints.close_keyboard', 'Close keyboard')
      alt = t('controller.hints.backspace', 'Backspace')
      alt2 = t('controller.hints.space', 'Space')
    } else if (installDialog) {
      back = t('controller.hints.close_dialog', 'Close dialog')
    } else if (target.closest('.MuiList-root')) {
      main = t('controller.hints.select', 'Select')
      back = t('controller.hints.close_options', 'Close options')
    }

    setMainActionHint(main)
    setAltActionHint(alt)
    setAltActionHint2(alt2)
    setBackActionHint(back)
  }

  // Hints shown when the user is inside a store webview. The bottom bar lives
  // in the host; the actions are forwarded to the webview preload
  // (`src/webviewPreload/index.ts`) by the gamepad helper.
  const applyWebviewHints = () => {
    setMainActionHint(t('controller.hints.select', 'Select'))
    setBackActionHint(t('controller.hints.exit', 'Exit'))
    setAltActionHint(t('controller.hints.url_bar', 'URL bar'))
    setAltActionHint2(t('controller.hints.search', 'Search'))
    setPrevPageHint(t('controller.hints.previous_page', 'Previous page'))
    setNextPageHint(t('controller.hints.next_page', 'Next page'))
    setMoveHint(t('controller.hints.move_focus', 'Move focus'))
    setScrollHint(t('controller.hints.scroll', 'Scroll'))
  }

  // proxy method to set hints depending on what's focused
  const setHints = (target: HTMLElement | null | typeof globalThis) => {
    // sometimes focus can be null or the window object
    if (!target || target === globalThis) {
      setMainActionHint('')
      setAltActionHint('')
      setAltActionHint2('')
      setBackActionHint('')
      return
    }

    setHintsFor(target as HTMLElement)
  }

  // listen to `controller-changed` custom events to set the controller brand
  // listen to `focus` events to detect the current focused element
  useEffect(() => {
    const onFocusChanged = (e: FocusEvent) => {
      // Inside a store webview the hints are driven by `applyWebviewHints` and
      // must not be overridden by host focus changes (URL bar, sidebar, ...).
      if (inWebview) return
      const tgt = !e.target ? null : (e.target as HTMLElement)
      setHasTablist(hasSwitchableTablist())
      setHints(tgt)
    }

    window.addEventListener('focus', onFocusChanged, true)

    return () => {
      window.removeEventListener('focus', onFocusChanged)
    }
  }, [inWebview])

  useEffect(() => {
    // check if there's any page to go back
    if (history?.state?.idx === 0) {
      setBackActionFallback('')
    } else {
      setBackActionFallback(t('controller.hints.back', 'Back'))
    }

    if (inWebview) {
      applyWebviewHints()
    } else {
      setHasTablist(hasSwitchableTablist())
      setPrevPageHint('')
      setNextPageHint('')
      setMoveHint('')
      setScrollHint('')
      // check focused element after a page change
      setHints(document.querySelector<HTMLElement>(':focus'))
    }
  }, [location, inWebview])

  useEffect(() => {
    // set the brand for the images to use
    if (activeController.match(/054c.*0ce6/i)) {
      setLayout('ps5')
    } else if (
      activeController.match(/054c|PS3|054c.*09cc|0268|'2563.*0523/i)
    ) {
      setLayout('ps4')
    } else if (activeController.match(/28de.*11ff/)) {
      setLayout('steam-deck')
    } else if (activeController.match(/microsoft|xbox/i)) {
      setLayout('xbox')
    } else {
      setLayout('steam-deck')
    }
  }, [activeController])

  // empty if no controller activated
  if (!activeController) {
    return <></>
  }

  const cloneLayout = ['gamecube', 'ps3-clone', 'n64-clone', 'genius'].includes(
    detectGamepadLayout(activeController)
  )
  const showTabHint =
    !inWebview &&
    !cloneLayout &&
    hasTablist &&
    (boundButtons.prevTab !== null || boundButtons.nextTab !== null)

  return (
    <div
      className={`controller-hints ${layout}${inWebview ? ' in-webview' : ''}`}
    >
      {boundButtons.main !== null && (
        <div className="hint">
          <ButtonGlyph index={boundButtons.main} />
          {mainActionHint || '–'}
        </div>
      )}
      {boundButtons.back !== null && (
        <div className="hint">
          <ButtonGlyph index={boundButtons.back} />
          {backActionHint || backActionFallback || '–'}
        </div>
      )}
      {boundButtons.context !== null && (
        <div className="hint">
          <ButtonGlyph index={boundButtons.context} />
          {altActionHint || '–'}
        </div>
      )}
      {boundButtons.alt !== null && (
        <div className="hint">
          <ButtonGlyph index={boundButtons.alt} />
          {altActionHint2 || '–'}
        </div>
      )}
      {inWebview && (
        <>
          {boundButtons.prev !== null && (
            <div className="hint">
              <ButtonGlyph index={boundButtons.prev} />
              {prevPageHint || '–'}
            </div>
          )}
          {boundButtons.next !== null && (
            <div className="hint">
              <ButtonGlyph index={boundButtons.next} />
              {nextPageHint || '–'}
            </div>
          )}
        </>
      )}
      {!inWebview &&
        hasTablist &&
        (boundButtons.prevTab !== null || boundButtons.nextTab !== null) && (
          <div className="hint">
            {boundButtons.prevTab !== null && (
              <ButtonGlyph index={boundButtons.prevTab} />
            )}
            {boundButtons.nextTab !== null && (
              <ButtonGlyph index={boundButtons.nextTab} />
            )}
            {t('controller.hints.switch_tab', 'Switch tab')}
          </div>
        )}
      {!showTabHint && (
        <div className="hint">
          <i className="buttonImage d-pad" />
          <i className="buttonImage left-stick" />
          {inWebview
            ? moveHint || t('controller.hints.move_focus', 'Move focus')
            : t('controller.hints.move_cursor', 'Move cursor')}
        </div>
      )}
      <div className="hint">
        <i className="buttonImage right-stick" />
        {scrollHint || t('controller.hints.scroll', 'Scroll')}
      </div>
    </div>
  )
}
