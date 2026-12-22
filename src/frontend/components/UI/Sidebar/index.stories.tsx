import { expect, screen } from 'storybook/test'
import type { Meta, StoryObj } from '@storybook/react-vite'
import type { Release } from 'common/types'

import Sidebar from '.'

const stableRelease: Release = {
  id: 1,
  type: 'stable',
  name: '3.0.1',
  tag_name: 'v3.0.1',
  html_url:
    'https://github.com/Heroic-Games-Launcher/HeroicGamesLauncher/releases/tag/v3.0.1',
  published_at: '2026-12-01T00:00:00Z',
  prerelease: false
}

const betaRelease: Release = {
  id: 2,
  type: 'beta',
  name: '3.1.0 Beta 4',
  tag_name: 'v3.1.0-beta.4',
  html_url:
    'https://github.com/Heroic-Games-Launcher/HeroicGamesLauncher/releases/tag/v3.1.0-beta.4',
  published_at: '2026-12-02T00:00:00Z',
  prerelease: true
}

const longBetaRelease: Release = {
  id: 3,
  type: 'beta',
  name: '3.1.0 Beta 100',
  tag_name: 'v3.1.0-beta.100',
  html_url:
    'https://github.com/Heroic-Games-Launcher/HeroicGamesLauncher/releases/tag/v3.1.0-beta.100',
  published_at: '2026-12-03T00:00:00Z',
  prerelease: true
}

const mockReleases = (releases: Release[]) => () => {
  window.api.getLatestReleases = () => Promise.resolve(releases)
  window.api.getHeroicVersion = () => Promise.resolve('3.0.0-beta.3')
  return () => {
    delete (window.api as Partial<typeof window.api>).getLatestReleases
    delete (window.api as Partial<typeof window.api>).getHeroicVersion
  }
}

const withSidebarWidth = (width: string | null) => () => {
  if (width === null) {
    localStorage.removeItem('sidebar-width')
  } else {
    localStorage.setItem('sidebar-width', width)
  }
  return () => localStorage.removeItem('sidebar-width')
}

const meta = {
  title: 'Patterns/Sidebar',
  component: Sidebar,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The app navigation rail. It is resizable by dragging its right edge and collapses to icons below 120px, with the width persisted in localStorage.'
      }
    }
  }
} satisfies Meta<typeof Sidebar>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {
  render: () => (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <Sidebar />
    </div>
  )
}

export const Collapsed: Story = {
  beforeEach: () => {
    localStorage.setItem('sidebar-width', '72')
    return () => localStorage.removeItem('sidebar-width')
  },
  render: () => (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <Sidebar />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('.Sidebar')).toHaveClass(
      'collapsed'
    )
  }
}

export const LinksToEveryScreen: Story = {
  render: () => (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <Sidebar />
    </div>
  ),
  play: async ({ canvas }) => {
    const links = canvas.getAllByRole('link')

    await expect(links.length).toBeGreaterThan(0)
  }
}

export const StableUpdate: Story = {
  beforeEach: mockReleases([stableRelease]),
  render: () => (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <Sidebar />
    </div>
  ),
  play: async () => {
    await expect(
      await screen.findByRole('link', { name: /Stable\s*v3\.0\.1/ })
    ).toBeInTheDocument()
  }
}

export const NarrowWithStableAndBeta: Story = {
  beforeEach: () => {
    const restoreWidth = withSidebarWidth('160')()
    const restoreReleases = mockReleases([stableRelease, betaRelease])()
    return () => {
      restoreWidth()
      restoreReleases()
    }
  },
  render: () => (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <Sidebar />
    </div>
  ),
  play: async () => {
    await expect(
      await screen.findByRole('link', { name: /Stable\s*v3\.0\.1/ })
    ).toBeInTheDocument()
    await expect(
      screen.getByRole('link', { name: /Beta\s*v3\.1\.0-beta\.4/ })
    ).toBeInTheDocument()
  }
}

export const NarrowWithLongBetaTag: Story = {
  beforeEach: () => {
    const restoreWidth = withSidebarWidth('160')()
    const restoreReleases = mockReleases([longBetaRelease])()
    return () => {
      restoreWidth()
      restoreReleases()
    }
  },
  render: () => (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <Sidebar />
    </div>
  ),
  play: async () => {
    await expect(await screen.findByText('v3.1.0-beta.100')).toBeInTheDocument()
  }
}

export const CollapsedWithUpdatePopover: Story = {
  beforeEach: () => {
    const restoreWidth = withSidebarWidth('72')()
    const restoreReleases = mockReleases([stableRelease, betaRelease])()
    return () => {
      restoreWidth()
      restoreReleases()
    }
  },
  render: () => (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <Sidebar />
    </div>
  ),
  play: async ({ canvas, userEvent }) => {
    const trigger = await canvas.findByRole('button', {
      name: 'Update available!'
    })
    await userEvent.click(trigger)
    await expect(trigger).toHaveAttribute('aria-expanded', 'true')
    await expect(screen.queryByRole('dialog')).toBeNull()
    const popover = await screen.findByRole('region', {
      name: 'Update available!'
    })
    await expect(popover).toBeInTheDocument()
    await expect(popover).toHaveAttribute('id', 'heroic-update-list')
    await expect(trigger).toHaveAttribute(
      'aria-controls',
      popover.getAttribute('id')
    )
    await expect(
      screen.getByRole('link', { name: /Stable\s*v3\.0\.1/ })
    ).toBeInTheDocument()
    await expect(
      screen.getByRole('link', { name: /Beta\s*v3\.1\.0-beta\.4/ })
    ).toBeInTheDocument()
  }
}

export const RTLStableAndBetaUpdate: Story = {
  globals: { direction: 'rtl' },
  beforeEach: mockReleases([stableRelease, betaRelease]),
  render: () => (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <Sidebar />
    </div>
  ),
  play: async () => {
    await expect(
      await screen.findByRole('link', { name: /Stable\s*v3\.0\.1/ })
    ).toBeInTheDocument()
  }
}

export const OnePieceThemeStableUpdate: Story = {
  globals: { theme: 'onePiece' },
  beforeEach: mockReleases([stableRelease]),
  render: () => (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <Sidebar />
    </div>
  ),
  play: async () => {
    await expect(
      await screen.findByRole('link', { name: /Stable\s*v3\.0\.1/ })
    ).toBeInTheDocument()
  }
}
