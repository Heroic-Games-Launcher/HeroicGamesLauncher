/**
 * @jest-environment jsdom
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import Tabs from '..'
import { GAMEPAD_TAB_EVENT } from 'frontend/helpers/settingsFocus'

jest.mock('../index.css', () => ({}))
jest.mock('../../Icon/index.css', () => ({}))

const items = [
  { value: 'one', label: 'One' },
  { value: 'two', label: 'Two' },
  { value: 'three', label: 'Three' }
]

const rects = [{ width: 10, height: 10 }] as unknown as DOMRectList

const dispatchTab = (direction: 1 | -1) => {
  window.dispatchEvent(
    new CustomEvent(GAMEPAD_TAB_EVENT, { detail: { direction } })
  )
}

describe('Tabs keyboard navigation', () => {
  it('moves focus and activates with arrows in auto mode', () => {
    const onChange = jest.fn()
    render(
      <Tabs items={items} value="one" onChange={onChange} idPrefix="test" />
    )

    const first = screen.getByRole('tab', { name: 'One' })
    const second = screen.getByRole('tab', { name: 'Two' })

    expect(first.getAttribute('tabindex')).toBe('0')
    expect(second.getAttribute('tabindex')).toBe('-1')
    expect(first.getAttribute('id')).toBe('test-one')
    expect(first.getAttribute('aria-controls')).toBe('testpanel-one')

    fireEvent.keyDown(first, { key: 'ArrowRight' })
    fireEvent.keyDown(second, { key: 'ArrowRight' })

    expect(onChange).toHaveBeenLastCalledWith('three')
    expect(document.activeElement).toBe(
      screen.getByRole('tab', { name: 'Three' })
    )

    fireEvent.keyDown(screen.getByRole('tab', { name: 'Three' }), {
      key: 'ArrowLeft'
    })

    expect(onChange).toHaveBeenLastCalledWith('two')
    expect(document.activeElement).toBe(second)
  })

  it('supports Home and End', () => {
    const onChange = jest.fn()
    render(
      <Tabs items={items} value="two" onChange={onChange} idPrefix="test" />
    )

    const middle = screen.getByRole('tab', { name: 'Two' })
    const last = screen.getByRole('tab', { name: 'Three' })

    fireEvent.keyDown(middle, { key: 'End' })
    expect(onChange).toHaveBeenLastCalledWith('three')
    expect(document.activeElement).toBe(last)

    fireEvent.keyDown(last, { key: 'Home' })
    expect(onChange).toHaveBeenLastCalledWith('one')
  })

  it('scrolls the selected tab and keyboard-focused tab into view', () => {
    const scrollIntoView = jest.fn()
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      writable: true,
      value: scrollIntoView
    })
    const onChange = jest.fn()
    const { rerender } = render(
      <Tabs
        items={items}
        value="one"
        onChange={onChange}
        idPrefix="test"
        activation="manual"
      />
    )

    expect(scrollIntoView).toHaveBeenLastCalledWith({
      inline: 'nearest',
      block: 'nearest'
    })
    scrollIntoView.mockClear()

    rerender(
      <Tabs
        items={items}
        value="three"
        onChange={onChange}
        idPrefix="test"
        activation="manual"
      />
    )
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    const selectedTab = screen.getByRole('tab', { name: 'Three' })
    expect(scrollIntoView.mock.contexts[0]).toBe(selectedTab)

    scrollIntoView.mockClear()
    fireEvent.keyDown(selectedTab, { key: 'Home' })
    const firstTab = screen.getByRole('tab', { name: 'One' })
    expect(document.activeElement).toBe(firstTab)
    expect(scrollIntoView).toHaveBeenCalledWith({
      inline: 'nearest',
      block: 'nearest'
    })
    expect(scrollIntoView.mock.contexts[0]).toBe(firstTab)
  })

  it('only moves focus in manual mode', () => {
    const onChange = jest.fn()
    render(
      <Tabs
        items={items}
        value="one"
        onChange={onChange}
        idPrefix="test"
        activation="manual"
      />
    )

    const first = screen.getByRole('tab', { name: 'One' })
    const second = screen.getByRole('tab', { name: 'Two' })
    const third = screen.getByRole('tab', { name: 'Three' })

    fireEvent.keyDown(first, { key: 'ArrowRight' })
    fireEvent.keyDown(second, { key: 'ArrowRight' })

    expect(onChange).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(third)

    fireEvent.keyDown(third, { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(second)
  })
})

describe('Tabs gamepad navigation', () => {
  beforeEach(() => {
    jest.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue(rects)
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('moves to the next and previous tab with wrap-around', () => {
    const onChange = jest.fn()
    const { rerender } = render(
      <Tabs items={items} value="one" onChange={onChange} gamepadNavigation />
    )

    document.querySelector<HTMLElement>('[role="tab"]')?.focus()
    act(() => dispatchTab(1))
    expect(onChange).toHaveBeenLastCalledWith('two')

    rerender(
      <Tabs items={items} value="three" onChange={onChange} gamepadNavigation />
    )
    act(() => dispatchTab(1))
    expect(onChange).toHaveBeenLastCalledWith('one')

    rerender(
      <Tabs items={items} value="one" onChange={onChange} gamepadNavigation />
    )
    act(() => dispatchTab(-1))
    expect(onChange).toHaveBeenLastCalledWith('three')
  })

  it('does nothing by default without opting in', () => {
    const onChange = jest.fn()
    render(<Tabs items={items} value="one" onChange={onChange} />)

    act(() => dispatchTab(1))

    expect(onChange).not.toHaveBeenCalled()
  })

  it('does nothing while console launch is active', () => {
    const onChange = jest.fn()
    render(
      <Tabs items={items} value="one" onChange={onChange} gamepadNavigation />
    )
    document.querySelector<HTMLElement>('[role="tab"]')?.focus()

    document.body.classList.add('console-launching')
    act(() => dispatchTab(1))
    document.body.classList.remove('console-launching')

    expect(onChange).not.toHaveBeenCalled()
  })

  it('does nothing when there is a single tab', () => {
    const onChange = jest.fn()
    render(
      <Tabs
        items={items.slice(0, 1)}
        value="one"
        onChange={onChange}
        gamepadNavigation
      />
    )

    document.querySelector<HTMLElement>('[role="tab"]')?.focus()
    act(() => dispatchTab(1))

    expect(onChange).not.toHaveBeenCalled()
  })

  it('moves focus and scrolls the new panel after switching', async () => {
    const onChange = jest.fn()
    render(
      <>
        <Tabs items={items} value="one" onChange={onChange} gamepadNavigation />
        <div id="tabpanel-two" role="tabpanel">
          <button id="panel-control">Panel control</button>
        </div>
      </>
    )

    const panel = document.getElementById('tabpanel-two')!
    panel.scrollTop = 120
    document.querySelector<HTMLElement>('[role="tab"]')?.focus()

    act(() => dispatchTab(1))

    await waitFor(() => {
      expect(document.activeElement?.id).toBe('panel-control')
    })
    expect(panel.scrollTop).toBe(0)
  })

  it('ignores the event when another tablist is preferred', () => {
    const onChange = jest.fn()
    document.body.innerHTML = `
      <div role="tablist" data-gamepad-tabs="true">
        <button role="tab" aria-selected="true">Other one</button>
        <button role="tab">Other two</button>
      </div>
    `

    document.querySelector<HTMLElement>('[role="tab"]')?.focus()
    render(
      <Tabs items={items} value="one" onChange={onChange} gamepadNavigation />
    )

    act(() => dispatchTab(1))

    expect(onChange).not.toHaveBeenCalled()
  })
})
