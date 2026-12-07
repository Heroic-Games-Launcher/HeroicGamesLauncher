/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen } from '@testing-library/react'

import LogSettings from '..'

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
  return React.createContext({
    epic: { library: [] },
    gog: { library: [] },
    amazon: { library: [] },
    zoom: { library: [], username: '' },
    itchio: { library: [], username: '' },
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

  it('toggles wrapping on the log box from the footer button', async () => {
    render(<LogSettings />)

    const toggle = await screen.findByRole('button', {
      name: 'Wrap long lines'
    })
    const logBox = document.querySelector('.log-box')
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    expect(logBox?.classList.contains('is-wrapped')).toBe(false)

    fireEvent.click(toggle)

    expect(toggle.getAttribute('aria-pressed')).toBe('true')
    expect(toggle.getAttribute('title')).toBe('Unwrap long lines')
    expect(logBox?.classList.contains('is-wrapped')).toBe(true)

    fireEvent.click(toggle)

    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    expect(toggle.getAttribute('title')).toBe('Wrap long lines')
    expect(logBox?.classList.contains('is-wrapped')).toBe(false)
  })

  it('hides the wrapping toggle when there is no log file', async () => {
    api.getLogContent.mockResolvedValue('')

    render(<LogSettings />)

    await screen.findByText('No log file found.')
    expect(screen.queryByRole('button', { name: 'Wrap long lines' })).toBeNull()
  })
})
