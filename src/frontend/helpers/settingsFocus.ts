/*
 * DOM focus helpers for gamepad navigation. Settings and tab panels are
 * vertical forms, so the gamepad walks focus in DOM order instead of relying
 * on spatial navigation, which prefers nearby columns.
 */

export const GAMEPAD_SKIP_ATTR = 'data-gamepad-skip'
export const GAMEPAD_TAB_EVENT = 'gamepad-tab'
export const GAMEPAD_TABLIST_EVENT = 'gamepad-tablist-changed'

const CONTROL_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), ' +
  'select:not([disabled]), textarea:not([disabled]), ' +
  '[tabindex]:not([tabindex="-1"]), .MuiSelect-select'

function isGamepadFocusable(element: HTMLElement): boolean {
  if (element.closest(`[${GAMEPAD_SKIP_ATTR}]`)) return false
  if (element.hasAttribute('disabled')) return false
  if (element.getAttribute('aria-disabled') === 'true') return false
  if (element.hidden || element.getClientRects().length === 0) return false

  return element.tabIndex >= 0 || element.classList.contains('MuiSelect-select')
}

export function getFocusableControls(scope: HTMLElement): HTMLElement[] {
  return Array.from(
    scope.querySelectorAll<HTMLElement>(CONTROL_SELECTOR)
  ).filter(isGamepadFocusable)
}

export function getActiveSettingsScope(): HTMLElement | null {
  const modal = document.querySelector<HTMLElement>('.settingsDialogContent')
  const pane =
    modal && modal.getClientRects().length > 0
      ? modal
      : document.querySelector<HTMLElement>('.settingsPane')
  if (!pane) return null

  // Games settings can nest tab panels; the last visible one is the active
  // panel in DOM order.
  const panels = Array.from(
    pane.querySelectorAll<HTMLElement>('[role="tabpanel"]')
  ).filter((panel) => !panel.hidden && panel.getClientRects().length > 0)

  return panels.at(-1) ?? pane
}

function clearGamepadRowFocus() {
  document
    .querySelectorAll('.SettingRow.gamepad-focus')
    .forEach((row) => row.classList.remove('gamepad-focus'))
  document
    .querySelectorAll('[data-gamepad-focused]')
    .forEach((element) => element.removeAttribute('data-gamepad-focused'))
}

export function focusControl(element: HTMLElement) {
  clearGamepadRowFocus()
  element.focus()
  element.setAttribute('data-gamepad-focused', 'true')

  const row = element.closest<HTMLElement>('.SettingRow')
  if (row) row.classList.add('gamepad-focus')

  element.addEventListener(
    'focusout',
    () => {
      element.removeAttribute('data-gamepad-focused')
      row?.classList.remove('gamepad-focus')
    },
    { once: true }
  )
}

export function focusFirstControlIn(
  scope: HTMLElement,
  preferToggle = true
): boolean {
  const controls = getFocusableControls(scope)
  if (!controls.length) return false

  const target =
    (preferToggle &&
      controls.find(
        (element) =>
          element.classList.contains('ToggleSwitch__input') ||
          !!element.closest('.ToggleSwitch')
      )) ||
    controls[0]

  focusControl(target)
  return true
}

export function focusFirstSettingsControl(): boolean {
  const scope = getActiveSettingsScope()
  return scope ? focusFirstControlIn(scope) : false
}

export function moveSettingsFocus(direction: 1 | -1): boolean {
  const scope = getActiveSettingsScope()
  if (!scope) return false

  const controls = getFocusableControls(scope)
  const current = controls.indexOf(document.activeElement as HTMLElement)
  if (current === -1) return focusFirstControlIn(scope)

  const next = controls[current + direction]
  if (!next) return true

  focusControl(next)
  return true
}

function isTextEditingControl(element: HTMLElement | null): boolean {
  if (!element) return false

  if (element.tagName === 'TEXTAREA') return true
  if (element.tagName !== 'INPUT') return false

  const type = (element as HTMLInputElement).type
  return !['checkbox', 'radio', 'button', 'submit', 'reset'].includes(type)
}

export function moveSettingsFocusHorizontal(direction: 1 | -1): boolean {
  const active = document.activeElement as HTMLElement | null
  const row = active?.closest<HTMLElement>('.SettingRow')
  if (!row || isTextEditingControl(active)) return false

  const controls = getFocusableControls(row)
  const current = controls.indexOf(active as HTMLElement)
  if (current === -1) return false

  const next = controls[current + direction]
  if (next) focusControl(next)
  return true
}

export function getVisibleTabButtons(tablist: HTMLElement): HTMLElement[] {
  return Array.from(
    tablist.querySelectorAll<HTMLElement>('[role="tab"]')
  ).filter(
    (tab) =>
      !tab.hasAttribute('disabled') &&
      tab.getAttribute('aria-disabled') !== 'true' &&
      tab.getClientRects().length > 0
  )
}

const isGamepadTabList = (list: HTMLElement) =>
  list.dataset.gamepadTabs === 'true'

export function getPreferredTabList(): HTMLElement | null {
  const active = document.activeElement as HTMLElement | null

  const focusedList = active?.closest<HTMLElement>('[role="tablist"]')
  if (
    focusedList &&
    isGamepadTabList(focusedList) &&
    getVisibleTabButtons(focusedList).length > 1
  ) {
    return focusedList
  }

  const panel = active?.closest<HTMLElement>('[role="tabpanel"]')
  if (panel?.id) {
    const pane = panel.closest<HTMLElement>(
      '.settingsPane, .settingsDialogContent'
    )
    const controllingTabs = Array.from(
      document.querySelectorAll<HTMLElement>('[role="tab"]')
    ).filter((tab) => tab.getAttribute('aria-controls') === panel.id)

    // The narrow settings sidebar and the inner GamesSettings tabs can share
    // the same legacy ids. Prefer the tablist living in the panel's own pane.
    const controllingTab =
      controllingTabs.find((tab) => {
        const list = tab.closest<HTMLElement>('[role="tablist"]')
        return (
          pane &&
          list?.closest<HTMLElement>(
            '.settingsPane, .settingsDialogContent'
          ) === pane
        )
      }) ?? controllingTabs[0]

    const list = controllingTab?.closest<HTMLElement>('[role="tablist"]')
    if (list && isGamepadTabList(list) && getVisibleTabButtons(list).length > 1)
      return list
  }

  return (
    Array.from(document.querySelectorAll<HTMLElement>('[role="tablist"]')).find(
      (list) =>
        list.getClientRects().length > 0 &&
        getVisibleTabButtons(list).length > 1
    ) ?? null
  )
}

export function hasSwitchableTablist(): boolean {
  return getPreferredTabList() !== null
}

export function scrollTabPanelToTop(tab: HTMLElement) {
  const panelId = tab.getAttribute('aria-controls')
  const panel = panelId ? document.getElementById(panelId) : null
  if (!panel) return

  panel.scrollTop = 0

  let parent = panel.parentElement
  while (parent) {
    const overflow = getComputedStyle(parent).overflowY
    if (
      (overflow === 'auto' || overflow === 'scroll') &&
      parent.scrollHeight > parent.clientHeight
    ) {
      parent.scrollTop = 0
      return
    }
    parent = parent.parentElement
  }

  // The settings page itself scrolls the document rather than a pane.
  if (panel.closest('.Settings')) {
    window.scrollTo({ top: 0 })
  }
}
