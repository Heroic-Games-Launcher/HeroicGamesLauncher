/**
 * @jest-environment jsdom
 */
import { act, renderHook } from '@testing-library/react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import ContextProvider from 'frontend/state/ContextProvider'
import { ContextType } from 'frontend/types'
import { hasHelp } from '../hasHelp'

const mockAddHelpItem = jest.fn()
const mockRemoveHelpItem = jest.fn()

let refreshProvider: () => void = () => undefined

function Wrapper({ children }: { children: ReactNode }) {
  const [, setTick] = useState(0)
  refreshProvider = () => setTick((tick) => tick + 1)

  // New context/help object on every render, while the methods stay stable
  // like they are in GlobalState.
  const value = {
    help: {
      items: {},
      addHelpItem: mockAddHelpItem,
      removeHelpItem: mockRemoveHelpItem
    }
  } as unknown as ContextType

  return (
    <ContextProvider.Provider value={value}>
      {children}
    </ContextProvider.Provider>
  )
}

beforeEach(() => {
  mockAddHelpItem.mockClear()
  mockRemoveHelpItem.mockClear()
})

describe('hasHelp', () => {
  it('registers once across re-renders with fresh JSX and removes on unmount', () => {
    const { rerender, unmount } = renderHook(
      ({ title }: { title: string }) =>
        hasHelp('login', title, <p>Fresh help content</p>),
      { wrapper: Wrapper, initialProps: { title: 'Login' } }
    )

    expect(mockAddHelpItem).toHaveBeenCalledTimes(1)
    expect(mockAddHelpItem).toHaveBeenCalledWith('login', {
      title: 'Login',
      content: expect.anything() as JSX.Element
    })

    rerender({ title: 'Login' })
    act(() => refreshProvider())
    rerender({ title: 'Login' })

    expect(mockAddHelpItem).toHaveBeenCalledTimes(1)
    expect(mockRemoveHelpItem).not.toHaveBeenCalled()

    unmount()

    expect(mockRemoveHelpItem).toHaveBeenCalledTimes(1)
    expect(mockRemoveHelpItem).toHaveBeenCalledWith('login')
  })

  it('registers a new id when the help item id changes', () => {
    const { rerender } = renderHook(
      ({ id }: { id: string }) => hasHelp(id, 'Title', <p>Content</p>),
      { wrapper: Wrapper, initialProps: { id: 'login' } }
    )

    rerender({ id: 'settings' })

    expect(mockRemoveHelpItem).toHaveBeenCalledWith('login')
    expect(mockAddHelpItem).toHaveBeenLastCalledWith('settings', {
      title: 'Title',
      content: expect.anything() as JSX.Element
    })
  })
})
