/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen } from '@testing-library/react'
import Tabs from '..'

jest.mock('../index.css', () => ({}))
jest.mock('../../Icon/index.css', () => ({}))

const items = [
  { value: 'one', label: 'One' },
  { value: 'two', label: 'Two' },
  { value: 'three', label: 'Three' }
]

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
