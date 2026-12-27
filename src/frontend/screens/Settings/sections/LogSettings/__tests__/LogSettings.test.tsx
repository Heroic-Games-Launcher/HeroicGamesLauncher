/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen } from '@testing-library/react'

import LogSettings from '..'
import type { ContextType } from 'frontend/types'
import type { PartialDeep } from 'type-fest'

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => fallback ?? key
  })
}))

jest.mock('frontend/helpers', () => ({
  openDiscordLink: jest.fn()
}))

jest.mock('frontend/state/GlobalStateV2', () => ({
  __esModule: true,
  default: {
    keys: () => ({ setUploadLogFileProps: jest.fn() }),
    setState: jest.fn()
  }
}))

jest.mock('frontend/state/ContextProvider', () => {
  const React = jest.requireActual<typeof import('react')>('react')
  return React.createContext<PartialDeep<ContextType>>({
    epic: { library: [] },
    gog: { library: [] },
    amazon: { library: [] },
    zoom: { library: [], username: '' },
    itchio: { library: [], username: '' },
    humbleBundle: { library: [] },
    steam: { library: [], enabled: false },
    sideloadedLibrary: []
  })
})

const api = {
  getLogContent: jest.fn(),
  showLogFileInFolder: jest.fn()
}

describe('LogSettings', () => {
  beforeEach(() => {
    api.getLogContent.mockResolvedValue('first line\nsecond line')
    Object.defineProperty(window, 'api', {
      configurable: true,
      value: api
    })
  })

  it('toggles wrapping on the log box from the floating button', async () => {
    render(<LogSettings />)

    const toggle = await screen.findByRole('button', {
      name: 'Wrap long lines'
    })
    const logBox = document.querySelector('.log-box')
    expect(toggle.closest('.log-box-wrapper')).not.toBeNull()
    expect(toggle.parentElement?.querySelector('.log-box')).toBe(logBox)
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    expect(logBox?.classList.contains('is-wrapped')).toBe(false)

    fireEvent.click(toggle)

    expect(toggle.getAttribute('aria-pressed')).toBe('true')
    expect(toggle.getAttribute('title')).toBe('Wrap long lines')
    expect(toggle.getAttribute('aria-label')).toBe('Wrap long lines')
    expect(logBox?.classList.contains('is-wrapped')).toBe(true)

    fireEvent.click(toggle)

    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    expect(toggle.getAttribute('title')).toBe('Wrap long lines')
    expect(toggle.getAttribute('aria-label')).toBe('Wrap long lines')
    expect(logBox?.classList.contains('is-wrapped')).toBe(false)
  })

  it('keeps wrapping when switching to another log', async () => {
    render(<LogSettings />)

    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Wrap long lines'
      })
    )
    const previousLogBox = document.querySelector('.log-box')

    api.getLogContent.mockResolvedValue('gog log line')
    fireEvent.click(screen.getByRole('button', { name: 'GOG' }))

    await screen.findByText('gog log line')
    const toggle = screen.getByRole('button', { name: 'Wrap long lines' })
    expect(document.querySelector('.log-box')).not.toBe(previousLogBox)
    expect(toggle.getAttribute('aria-pressed')).toBe('true')
    expect(
      document.querySelector('.log-box')?.classList.contains('is-wrapped')
    ).toBe(true)
  })

  it('re-pins to the end after wrapping when the log was at the end', async () => {
    render(<LogSettings />)

    const toggle = await screen.findByRole('button', {
      name: 'Wrap long lines'
    })
    const logBox = document.querySelector('.log-box') as HTMLElement
    let scrollHeight = 1000
    Object.defineProperty(logBox, 'scrollHeight', {
      configurable: true,
      get: () => scrollHeight
    })
    Object.defineProperty(logBox, 'clientHeight', {
      configurable: true,
      get: () => 300
    })

    logBox.scrollTop = 700
    fireEvent.scroll(logBox)
    expect(
      screen.getByRole('button', { name: 'Jump to the start of the log' })
    ).toBeTruthy()

    scrollHeight = 2000
    fireEvent.click(toggle)

    expect(logBox.scrollTop).toBe(2000)
    expect(
      screen.getByRole('button', { name: 'Jump to the start of the log' })
    ).toBeTruthy()
  })

  it('keeps the scroll position after wrapping when the log was not at the end', async () => {
    render(<LogSettings />)

    const toggle = await screen.findByRole('button', {
      name: 'Wrap long lines'
    })
    const logBox = document.querySelector('.log-box') as HTMLElement
    let scrollHeight = 1000
    Object.defineProperty(logBox, 'scrollHeight', {
      configurable: true,
      get: () => scrollHeight
    })
    Object.defineProperty(logBox, 'clientHeight', {
      configurable: true,
      get: () => 300
    })

    logBox.scrollTop = 300
    fireEvent.scroll(logBox)
    expect(
      screen.getByRole('button', { name: 'Jump to the end of the log' })
    ).toBeTruthy()

    scrollHeight = 2000
    fireEvent.click(toggle)

    expect(logBox.scrollTop).toBe(300)
  })

  it('hides the wrapping toggle when there is no log file', async () => {
    api.getLogContent.mockResolvedValue('')

    render(<LogSettings />)

    await screen.findByText('No log file found.')
    expect(screen.queryByRole('button', { name: 'Wrap long lines' })).toBeNull()
  })
})
