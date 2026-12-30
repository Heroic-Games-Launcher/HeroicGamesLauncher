/**
 * @jest-environment jsdom
 */
import '@testing-library/jest-dom'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Release } from 'common/types'
import HeroicVersion from '..'

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, fallback?: string, options?: Record<string, unknown>) =>
      (fallback ?? _key).replace(/{{\s*(\w+)\s*}}/g, (_match, name) =>
        String(options?.[name] ?? '')
      )
  })
}))

jest.mock('frontend/state/ContextProvider', () => {
  const ReactModule = jest.requireActual<typeof import('react')>('react')
  return ReactModule.createContext({
    hideChangelogsOnStartup: true,
    lastChangelogShown: '',
    setLastChangelogShown: jest.fn()
  })
})

jest.mock('frontend/components/Tour/TourButton', () => {
  const ReactModule = jest.requireActual<typeof import('react')>('react')
  return () => ReactModule.createElement('span', { 'data-testid': 'tour' })
})

jest.mock('../../../../ChangelogModal', () => {
  const ReactModule = jest.requireActual<typeof import('react')>('react')
  return {
    ChangelogModal: ({ onClose }: { onClose: () => void }) =>
      ReactModule.createElement(
        'div',
        { 'data-testid': 'changelog-modal' },
        ReactModule.createElement('button', { onClick: onClose }, 'close')
      )
  }
})

const stableRelease: Release = {
  id: 1,
  html_url:
    'https://github.com/Heroic-Games-Launcher/HeroicGamesLauncher/releases/tag/v3.0.1',
  name: '3.0.1',
  tag_name: 'v3.0.1',
  published_at: '2026-12-01T00:00:00Z',
  prerelease: false,
  type: 'stable'
}

const betaRelease: Release = {
  id: 2,
  html_url:
    'https://github.com/Heroic-Games-Launcher/HeroicGamesLauncher/releases/tag/v3.1.0-beta.4',
  name: '3.1.0 Beta 4',
  tag_name: 'v3.1.0-beta.4',
  published_at: '2026-12-02T00:00:00Z',
  prerelease: true,
  type: 'beta'
}

const api = {
  getHeroicVersion: jest.fn(),
  logInfo: jest.fn(),
  clearCache: jest.fn(),
  getLatestReleases: jest.fn(),
  openExternalUrl: jest.fn()
}

const renderHeroicVersion = (isCollapsed = false) =>
  render(<HeroicVersion isCollapsed={isCollapsed} />)

describe('HeroicVersion', () => {
  beforeEach(() => {
    api.getHeroicVersion.mockResolvedValue('3.0.0-beta.3')
    api.getLatestReleases.mockResolvedValue([])
    Object.defineProperty(window, 'api', {
      configurable: true,
      value: api
    })
  })

  it('renders nothing extra when there are no new releases', async () => {
    renderHeroicVersion()

    expect(await screen.findByText('3.0.0-beta.3')).toBeInTheDocument()
    expect(screen.queryByText('Update available!')).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('shows stable before beta when both are available', async () => {
    api.getLatestReleases.mockResolvedValue([betaRelease, stableRelease])

    renderHeroicVersion()

    expect(await screen.findByText('Update available!')).toBeInTheDocument()
    const links = screen.getAllByRole('link')
    expect(links).toHaveLength(3)
    expect(links[0]).toHaveTextContent('Stablev3.0.1')
    expect(links[1]).toHaveTextContent('Betav3.1.0-beta.4')
    expect(links[0]).toHaveAttribute('href', stableRelease.html_url)
    expect(links[0]).toHaveAttribute('title', 'Open v3.0.1 on GitHub')
    expect(links[1]).toHaveAttribute('href', betaRelease.html_url)
    expect(links[1]).toHaveAttribute('title', 'Open v3.1.0-beta.4 on GitHub')
  })

  it('shows only beta when only beta is returned', async () => {
    api.getLatestReleases.mockResolvedValue([betaRelease])

    renderHeroicVersion()

    expect(await screen.findByText('Beta')).toBeInTheDocument()
    expect(screen.queryByText('Stable')).not.toBeInTheDocument()
  })

  it('opens the release URL on click and Enter without navigating', async () => {
    const user = userEvent.setup()
    api.getLatestReleases.mockResolvedValue([stableRelease])

    renderHeroicVersion()

    const link = await screen.findByRole('link', {
      name: /Stable\s*v3\.0\.1/
    })
    fireEvent.click(link)
    expect(api.openExternalUrl).toHaveBeenCalledTimes(1)
    expect(api.openExternalUrl).toHaveBeenCalledWith(stableRelease.html_url)

    link.focus()
    await user.keyboard('{Enter}')
    expect(api.openExternalUrl).toHaveBeenCalledTimes(2)
  })

  it('still opens the changelog from the version line', async () => {
    renderHeroicVersion()

    await waitFor(() =>
      expect(document.querySelector('.heroicVersion')).not.toBeNull()
    )
    const version = document.querySelector('.heroicVersion')
    expect(version).not.toBeNull()
    fireEvent.click(version as Element)
    expect(screen.getByTestId('changelog-modal')).toBeInTheDocument()
  })

  it('renders collapsed trigger and popover with keyboard and outside dismissal', async () => {
    api.getLatestReleases.mockResolvedValue([betaRelease, stableRelease])

    renderHeroicVersion(true)

    const trigger = await screen.findByRole('button', {
      name: 'Update available!'
    })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(trigger).toHaveAttribute('aria-controls', 'heroic-update-list')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('region')).not.toBeInTheDocument()

    fireEvent.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    const popover = screen.getByRole('region', { name: 'Update available!' })
    expect(popover).toBeInTheDocument()
    expect(popover).toHaveAttribute('id', 'heroic-update-list')
    expect(trigger).toHaveAttribute('aria-controls', popover.getAttribute('id'))
    expect(popover).toHaveAttribute('aria-labelledby', 'heroic-update-title')
    expect(screen.getAllByText('Update available!')).toHaveLength(1)
    expect(document.querySelectorAll('#heroic-update-title')).toHaveLength(1)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getAllByRole('link')).toHaveLength(3)
    expect(screen.getByText('Stable')).toBeInTheDocument()
    expect(screen.getByText('Beta')).toBeInTheDocument()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(trigger).toHaveFocus()

    fireEvent.click(trigger)
    expect(
      screen.getByRole('region', { name: 'Update available!' })
    ).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('region')).not.toBeInTheDocument()

    fireEvent.click(trigger)
    const releaseLink = screen.getByRole('link', { name: /Stable\s*v3\.0\.1/ })
    fireEvent.click(releaseLink)
    expect(api.openExternalUrl).toHaveBeenCalledWith(stableRelease.html_url)
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('does not show the collapsed trigger without updates', async () => {
    renderHeroicVersion(true)

    await screen.findByText('3.0.0-beta.3')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('refetches on the settings event and ignores stale responses', async () => {
    let resolveFirst!: (releases: Release[]) => void
    api.getLatestReleases
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve
          })
      )
      .mockResolvedValueOnce([betaRelease])

    renderHeroicVersion()
    await waitFor(() => expect(api.getLatestReleases).toHaveBeenCalledTimes(1))

    act(() => {
      window.dispatchEvent(new Event('heroic-update-settings-changed'))
    })
    await waitFor(() => expect(api.getLatestReleases).toHaveBeenCalledTimes(2))
    expect(await screen.findByText('Beta')).toBeInTheDocument()

    await act(async () => {
      resolveFirst([stableRelease])
    })
    expect(screen.queryByText('Stable')).not.toBeInTheDocument()
    expect(screen.getByText('Beta')).toBeInTheDocument()
  })
})
