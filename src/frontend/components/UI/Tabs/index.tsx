import { KeyboardEvent, useEffect, useRef } from 'react'
import type { LucideIcon } from 'lucide-react'
import classNames from 'classnames'
import Icon from '../Icon'
import {
  focusFirstControlIn,
  focusTabControl,
  forgetGamepadTabList,
  GAMEPAD_TAB_EVENT,
  GAMEPAD_TABLIST_EVENT,
  getPreferredTabList,
  isTabSwitchingBlocked,
  getVisibleTabButtons,
  rememberGamepadTabListForFocus,
  scrollTabPanelToTop
} from 'frontend/helpers/settingsFocus'
import './index.css'

export interface TabItem<T extends string> {
  value: T
  label: string
  glyph?: LucideIcon
}

type TabActivation = 'auto' | 'manual'

interface TabsProps<T extends string> {
  items: TabItem<T>[]
  value: T
  onChange: (value: T) => void
  className?: string
  'aria-label'?: string
  // Prefix for the tab and tabpanel ids. The default keeps the historical ids.
  idPrefix?: string
  // `auto` activates a tab when arrowing to it; `manual` only moves focus.
  activation?: TabActivation
  // Opt in to L2/R2 tab switching. Off by default so existing tablists keep
  // their current keyboard/mouse behaviour.
  gamepadNavigation?: boolean
}

export default function Tabs<T extends string>({
  items,
  value,
  onChange,
  className,
  idPrefix = 'tab',
  activation = 'auto',
  gamepadNavigation = false,
  'aria-label': ariaLabel
}: TabsProps<T>) {
  const tabsRef = useRef<Array<HTMLButtonElement | null>>([])
  const rootRef = useRef<HTMLDivElement>(null)
  const itemValues = items.map((item) => item.value).join('|')

  const scrollTabIntoView = (tab: HTMLElement | null | undefined) => {
    tab?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' })
  }

  const focusTab = (index: number) => {
    const next = items[index]
    if (!next) return

    const button = tabsRef.current[index]
    button?.focus()
    scrollTabIntoView(button)
    if (activation === 'auto') {
      onChange(next.value)
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // In manual mode `value` does not follow focus, so start from the tab that
    // actually has focus. The event target and selected value are fallbacks.
    const focused = tabsRef.current.findIndex(
      (tab) => tab === document.activeElement
    )
    const target = (event.target as HTMLElement).closest('[role="tab"]')
    const targetIndex = tabsRef.current.findIndex((tab) => tab === target)
    const selected = items.findIndex((item) => item.value === value)
    const current =
      focused !== -1 ? focused : targetIndex !== -1 ? targetIndex : selected
    if (current === -1) return

    let next = current
    switch (event.key) {
      case 'ArrowRight':
        next = (current + 1) % items.length
        break
      case 'ArrowLeft':
        next = (current - 1 + items.length) % items.length
        break
      case 'Home':
        next = 0
        break
      case 'End':
        next = items.length - 1
        break
      default:
        return
    }

    event.preventDefault()
    focusTab(next)
  }

  useEffect(() => {
    const selectedIndex = itemValues.split('|').indexOf(value)
    scrollTabIntoView(tabsRef.current[selectedIndex])
  }, [value, itemValues])

  useEffect(() => {
    if (!gamepadNavigation) return

    window.dispatchEvent(new Event(GAMEPAD_TABLIST_EVENT))
    return () => {
      window.dispatchEvent(new Event(GAMEPAD_TABLIST_EVENT))
    }
  }, [items.length, gamepadNavigation])

  useEffect(() => {
    if (!gamepadNavigation) return

    const root = rootRef.current
    return () => forgetGamepadTabList(root)
  }, [gamepadNavigation])

  useEffect(() => {
    if (!gamepadNavigation) return

    const onFocusIn = (event: FocusEvent) => {
      rememberGamepadTabListForFocus(event.target as HTMLElement)
    }

    document.addEventListener('focusin', onFocusIn, true)
    return () => document.removeEventListener('focusin', onFocusIn, true)
  }, [gamepadNavigation])

  useEffect(() => {
    if (!gamepadNavigation) return

    const onGamepadTab = (event: Event) => {
      const root = rootRef.current
      if (!root || isTabSwitchingBlocked() || getPreferredTabList() !== root)
        return

      const buttons = getVisibleTabButtons(root)
      if (buttons.length <= 1) return

      const direction = (event as CustomEvent<{ direction: number }>).detail
        ?.direction
      if (direction !== 1 && direction !== -1) return

      const current = buttons.findIndex(
        (button) => button.getAttribute('aria-selected') === 'true'
      )
      const next =
        buttons[(current + direction + buttons.length) % buttons.length]
      if (!next) return

      rememberGamepadTabListForFocus(root)
      next.click()
      scrollTabIntoView(next)
      requestAnimationFrame(() => {
        const panelId = next.getAttribute('aria-controls')
        const panel = panelId ? document.getElementById(panelId) : null
        if (!panel || !focusFirstControlIn(panel)) focusTabControl(next)
        scrollTabPanelToTop(next)
      })
    }

    window.addEventListener(GAMEPAD_TAB_EVENT, onGamepadTab)
    return () => window.removeEventListener(GAMEPAD_TAB_EVENT, onGamepadTab)
  }, [gamepadNavigation])

  return (
    <div
      ref={rootRef}
      className={classNames('Tabs', 'scrollbar--none', className)}
      role="tablist"
      data-gamepad-tabs={gamepadNavigation ? 'true' : undefined}
      aria-label={ariaLabel}
      onKeyDown={onKeyDown}
    >
      {items.map((item, index) => {
        const selected = item.value === value

        return (
          <button
            key={item.value}
            ref={(element) => {
              tabsRef.current[index] = element
            }}
            type="button"
            role="tab"
            id={`${idPrefix}-${item.value}`}
            aria-selected={selected}
            aria-controls={`${idPrefix}panel-${item.value}`}
            tabIndex={selected ? 0 : -1}
            className={classNames('Tabs__tab', {
              'Tabs__tab--active': selected
            })}
            onClick={() => onChange(item.value)}
          >
            {item.glyph && <Icon glyph={item.glyph} size="sm" />}
            {item.label}
          </button>
        )
      })}
    </div>
  )
}
