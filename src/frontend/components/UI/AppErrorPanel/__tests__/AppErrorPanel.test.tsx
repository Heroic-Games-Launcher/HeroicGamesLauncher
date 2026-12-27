/**
 * @jest-environment jsdom
 */
import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { FolderOpen } from 'lucide-react'
import AppErrorPanel, {
  type AppErrorContextItem,
  type AppErrorMenuAction
} from '..'

jest.mock('react-router-dom', () => ({
  isRouteErrorResponse: (error: unknown) =>
    Boolean(
      error &&
      typeof error === 'object' &&
      'status' in error &&
      'statusText' in error
    )
}))

let mockUnknownError = 'Unknown error'

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) =>
      key === 'error.unknown-error' ? mockUnknownError : (fallback ?? key)
  })
}))

jest.mock('../index.css', () => ({}))
jest.mock('../../Badge/index.css', () => ({}))
jest.mock('../../Button/index.css', () => ({}))
jest.mock('../../Icon/index.css', () => ({}))
jest.mock('../../Panel/index.css', () => ({}))
let mockLogTooLarge = false

jest.mock('../../AppErrorBoundary/logReport', () => ({
  isLogTooLarge: () => mockLogTooLarge
}))

const context: AppErrorContextItem[] = [
  { label: 'Game', value: 'Doom + Doom II' },
  { label: 'Store', value: 'GOG' },
  { label: 'Runner', value: 'gog' },
  { label: 'Error', value: 'Unknown error' }
]

const api = {
  getHeroicVersion: jest.fn(async () => '3.0.0'),
  getLogContent: jest.fn(async () => 'Heroic log line'),
  systemInfo: { get: jest.fn(async () => ({ os: 'linux' })) },
  clipboardWriteText: jest.fn(async () => undefined),
  showLogFileInFolder: jest.fn(),
  openExternalUrl: jest.fn(),
  logError: jest.fn()
}

type PanelProps = React.ComponentProps<typeof AppErrorPanel>

const renderPanel = (props: Partial<PanelProps> = {}) => {
  const onRetry = jest.fn()
  const onReset = jest.fn()
  const onBack = jest.fn()

  const menuActionsAfter: AppErrorMenuAction[] = [
    {
      id: 'back-to-library',
      label: 'Back to library',
      icon: FolderOpen,
      mirror: true,
      onSelect: onBack
    },
    {
      id: 'reset-heroic',
      label: 'Reset Heroic',
      icon: FolderOpen,
      onSelect: onReset,
      danger: true
    }
  ]

  render(
    <AppErrorPanel
      variant="inline"
      title="Install info unavailable"
      subtitle="Heroic couldn't load the install information for Doom + Doom II from GOG."
      error={undefined}
      route="/game/gog/doom"
      context={context}
      primaryAction={{ label: 'Try again', onClick: onRetry }}
      menuActionsAfter={menuActionsAfter}
      {...props}
    />
  )

  return { onRetry, onReset, onBack }
}

describe('AppErrorPanel inline', () => {
  let writeText: jest.Mock

  beforeEach(() => {
    mockLogTooLarge = false
    mockUnknownError = 'Unknown error'
    writeText = jest.fn(async () => undefined)

    global.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver

    api.getHeroicVersion.mockResolvedValue('3.0.0')
    api.getLogContent.mockResolvedValue('Heroic log line')
    api.systemInfo.get.mockResolvedValue({ os: 'linux' })
    api.clipboardWriteText.mockResolvedValue(undefined)
    api.showLogFileInFolder.mockImplementation(() => undefined)
    api.openExternalUrl.mockImplementation(() => undefined)
    api.logError.mockImplementation(() => undefined)

    Object.defineProperty(window, 'api', {
      configurable: true,
      value: api
    })
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText }
    })
  })

  it('renders the GOG inline panel with context and an accessible status', () => {
    renderPanel()

    const status = screen.getByRole('status')
    const title = screen.getByRole('heading', {
      name: 'Install info unavailable'
    })

    expect(status.getAttribute('aria-labelledby')).toBe(title.id)
    expect(status.getAttribute('aria-describedby')).toBeTruthy()
    expect(status.getAttribute('aria-live')).toBe('polite')
    expect(screen.getAllByText(/Doom \+ Doom II/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/GOG/).length).toBeGreaterThan(0)
    expect(screen.getAllByText('gog').length).toBeGreaterThan(0)
    expect(document.querySelector('.AppError__error')).toBeNull()
    expect(document.querySelector('.AppError__stack')?.textContent).toContain(
      'Unknown error'
    )

    const labels = Array.from(
      document.querySelectorAll('.AppError__contextRow dt')
    ).map((element) => element.textContent)
    expect(labels).toEqual(['Game', 'Store', 'Runner'])
  })

  it('renders the Zoom case with its store and runner', () => {
    renderPanel({
      error: new Error('Zoom Platform is disabled'),
      context: [
        { label: 'Game', value: 'Doom + Doom II' },
        { label: 'Store', value: 'Zoom Platform' },
        { label: 'Runner', value: 'zoom' },
        { label: 'Error', value: 'Zoom Platform is disabled' }
      ]
    })

    expect(screen.getByText('Zoom Platform')).toBeTruthy()
    expect(screen.getByText('zoom')).toBeTruthy()
    expect(
      screen.getAllByText('Zoom Platform is disabled').length
    ).toBeGreaterThan(0)
  })

  it('calls Try again from the primary action', () => {
    const { onRetry } = renderPanel()

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('shows Trying again and then the still unavailable feedback', async () => {
    let resolveRetry: () => void = () => undefined
    const retry = new Promise<void>((resolve) => {
      resolveRetry = resolve
    })

    renderPanel({
      primaryAction: { label: 'Try again', onClick: () => retry }
    })

    const button = screen.getByRole('button', { name: 'Try again' })
    button.focus()
    fireEvent.click(button)

    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(button.hasAttribute('disabled')).toBe(false)
    expect(document.activeElement).toBe(button)
    expect(screen.getByText('Trying again…')).toBeTruthy()

    resolveRetry()

    await waitFor(() => {
      expect(
        screen.getByText(
          'Still unavailable. Try Refresh library or Clear cache from More.'
        )
      ).toBeTruthy()
    })
  })

  it('never adds an Error row to the context', () => {
    const inline = render(
      <AppErrorPanel
        variant="inline"
        title="Install info unavailable"
        subtitle="Subtitle"
        error={new Error('gogdl failed')}
        context={context}
      />
    )

    expect(
      Array.from(document.querySelectorAll('.AppError__contextRow dt')).map(
        (element) => element.textContent
      )
    ).toEqual(['Game', 'Store', 'Runner'])
    inline.unmount()

    render(
      <AppErrorPanel
        variant="page"
        title="Page unavailable"
        subtitle="Page failed"
        error={new Error('gogdl failed')}
        context={[]}
      />
    )

    expect(document.querySelector('.AppError__context')).toBeNull()
  })

  it('uses the translated unknown error copy', () => {
    mockUnknownError = 'Erro desconhecido'

    renderPanel({ error: undefined })

    expect(document.querySelector('.AppError__error')).toBeNull()
    expect(document.querySelector('.AppError__stack')?.textContent).toContain(
      'Erro desconhecido'
    )
  })

  it('renders the badge and message inline when there is a real error', () => {
    renderPanel({ error: new Error('gogdl failed') })

    expect(document.querySelector('.AppError__error')).not.toBeNull()
    expect(screen.getByText('gogdl failed')).toBeTruthy()
  })

  it('always renders the badge and message on page', () => {
    const page = render(
      <AppErrorPanel
        variant="page"
        title="Page unavailable"
        subtitle="Page failed"
        error={undefined}
      />
    )

    expect(document.querySelector('.AppError__error')).not.toBeNull()
    expect(document.querySelector('.AppError__stack')?.textContent).toContain(
      'Unknown error'
    )

    page.unmount()
  })

  it('lists the more actions and asks for confirmation on reset', () => {
    const { onReset, onBack } = renderPanel()

    fireEvent.click(screen.getByRole('button', { name: 'More actions' }))

    expect(
      screen.getByRole('menuitem', { name: 'Open log folder' })
    ).toBeTruthy()
    expect(
      screen.getByRole('menuitem', { name: 'Download error report' })
    ).toBeTruthy()
    expect(
      screen.getByRole('menuitem', { name: 'Report on GitHub' })
    ).toBeTruthy()
    expect(
      screen.getByRole('menuitem', { name: 'Back to library' })
    ).toBeTruthy()

    const back = screen.getByRole('menuitem', { name: 'Back to library' })
    expect(back.querySelector('.AppError__mirror')).not.toBeNull()

    fireEvent.click(back)
    expect(onBack).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'More actions' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Reset Heroic' }))

    expect(onReset).toHaveBeenCalledTimes(1)
  })

  it('copies a report with the context and confirms through aria-live', async () => {
    renderPanel()
    await waitFor(() => expect(api.getLogContent).toHaveBeenCalled())

    fireEvent.click(screen.getByRole('button', { name: 'Copy error report' }))

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1)
    })

    const report = writeText.mock.calls[0][0] as string
    expect(report).toContain('Game: Doom + Doom II')
    expect(report).toContain('Store: GOG')
    expect(report).toContain('Runner: gog')
    expect(report).toContain('Heroic log line')

    const feedback = screen.getByText(/Error report copied/)
    expect(feedback.parentElement?.getAttribute('aria-live')).toBe('polite')
  })

  it('scrubs tokens from the message, details and copied report', async () => {
    const secretMessage =
      'request failed access_token=gog-secret Authorization: Bearer epic-secret'
    api.getLogContent.mockResolvedValue(
      'log access_token=log-secret\nnormal log line'
    )

    renderPanel({
      error: new Error(secretMessage),
      context: [
        { label: 'Game', value: 'Doom + Doom II' },
        { label: 'Store', value: 'GOG' },
        { label: 'Runner', value: 'gog' },
        { label: 'Error', value: secretMessage }
      ]
    })

    await waitFor(() => expect(api.getLogContent).toHaveBeenCalled())

    expect(screen.queryByText(/gog-secret/)).toBeNull()
    expect(screen.queryByText(/epic-secret/)).toBeNull()
    expect(screen.getAllByText(/\[redacted\]/).length).toBeGreaterThan(0)

    const summary = screen.getByText('Technical details')
    const details = summary.closest('details') as HTMLDetailsElement
    details.open = true
    fireEvent(details, new Event('toggle'))

    const technical = details.querySelector('pre')?.textContent ?? ''
    expect(technical).not.toContain('gog-secret')
    expect(technical).not.toContain('epic-secret')
    expect(technical).not.toContain('log-secret')
    expect(technical).toContain('[redacted]')

    fireEvent.click(screen.getByRole('button', { name: 'Copy error report' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1))

    const report = writeText.mock.calls[0][0] as string
    expect(report).not.toContain('gog-secret')
    expect(report).not.toContain('epic-secret')
    expect(report).not.toContain('log-secret')
    expect(report).toContain('[redacted]')
  })

  it('shows the version caption only on the page variant', async () => {
    const page = render(
      <AppErrorPanel
        variant="page"
        title="Page unavailable"
        subtitle="Page failed"
        error={new Error('boom')}
      />
    )

    await waitFor(() => {
      expect(document.querySelector('.AppError__caption')).not.toBeNull()
    })
    page.unmount()

    render(
      <AppErrorPanel
        variant="shell"
        title="Shell unavailable"
        subtitle="Shell failed"
        error={new Error('boom')}
      />
    )

    await waitFor(() => {
      expect(document.querySelector('.AppError__caption')).toBeNull()
    })
  })

  it('hides the download menu item when the secondary action downloads', async () => {
    mockLogTooLarge = true
    renderPanel()

    await waitFor(() => expect(api.getLogContent).toHaveBeenCalled())

    expect(
      screen.getByRole('button', { name: 'Download error report' })
    ).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'More actions' }))

    expect(
      screen.queryByRole('menuitem', { name: 'Download error report' })
    ).toBeNull()
  })

  it('expands technical details and reports the route, version and platform', async () => {
    renderPanel()

    const summary = screen.getByText('Technical details')
    const details = summary.closest('details') as HTMLDetailsElement

    details.open = true
    fireEvent(details, new Event('toggle'))

    expect(summary.hasAttribute('aria-expanded')).toBe(false)
    await waitFor(() => {
      expect(screen.getByText(/Route: \/game\/gog\/doom/)).toBeTruthy()
    })
    expect(screen.getByText(/Heroic version: 3.0.0/)).toBeTruthy()
    expect(screen.getByText(/Platform:/)).toBeTruthy()
  })

  it('clamps a long message and can show all of it', async () => {
    const scrollHeight = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'scrollHeight'
    )
    const clientHeight = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'clientHeight'
    )

    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,
      value: 120
    })
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
      configurable: true,
      value: 40
    })

    const originalResizeObserver = global.ResizeObserver
    global.ResizeObserver = class {
      constructor(private readonly callback: () => void) {}
      observe() {
        this.callback()
      }
      disconnect() {}
    } as unknown as typeof ResizeObserver

    renderPanel({
      error: new Error('A long install error message that will not fit')
    })

    const showFull = await screen.findByRole('button', {
      name: 'Show full message'
    })
    const message = screen.getByText(
      'A long install error message that will not fit'
    )

    expect(message.className).not.toContain('is-expanded')

    fireEvent.click(showFull)

    expect(message.className).toContain('is-expanded')

    if (scrollHeight) {
      Object.defineProperty(HTMLElement.prototype, 'scrollHeight', scrollHeight)
    }
    if (clientHeight) {
      Object.defineProperty(HTMLElement.prototype, 'clientHeight', clientHeight)
    }
    global.ResizeObserver = originalResizeObserver
  })
})
