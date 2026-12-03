import { KeyboardEvent, useRef } from 'react'
import type { LucideIcon } from 'lucide-react'
import classNames from 'classnames'
import Icon from '../Icon'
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
}

export default function Tabs<T extends string>({
  items,
  value,
  onChange,
  className,
  idPrefix = 'tab',
  activation = 'auto',
  'aria-label': ariaLabel
}: TabsProps<T>) {
  const tabsRef = useRef<Array<HTMLButtonElement | null>>([])

  const focusTab = (index: number) => {
    const next = items[index]
    if (!next) return

    tabsRef.current[index]?.focus()
    if (activation === 'auto') {
      onChange(next.value)
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const current = items.findIndex((item) => item.value === value)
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

  return (
    <div
      className={classNames('Tabs', 'scrollbar--none', className)}
      role="tablist"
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
