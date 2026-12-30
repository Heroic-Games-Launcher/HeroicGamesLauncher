import { useContext } from 'react'
import { Navigate } from 'react-router-dom'
import type { GameInfo, GameStatus } from 'common/types'
import ContextProvider from 'frontend/state/ContextProvider'
import { expect, userEvent } from 'storybook/test'
import type { Meta, StoryObj } from '@storybook/react-vite'

import Sidebar from '.'

function game(
  appName: string,
  title: string,
  runner: GameInfo['runner'] = 'legendary'
): GameInfo {
  return {
    runner,
    app_name: appName,
    title,
    art_cover: '',
    art_square: '',
    install: {},
    is_installed: true,
    canRunOffline: true
  }
}

const library = [
  game('hollow', 'Hollow Knight'),
  game('celeste', 'Celeste', 'gog'),
  game('hades', 'Hades', 'steam')
]

const allUpdates = ['hollow', 'celeste', 'hades']

function WithSidebarState({
  updates = [],
  libraryStatus = [],
  children
}: {
  updates?: string[]
  libraryStatus?: GameStatus[]
  children: React.ReactNode
}) {
  const appContext = useContext(ContextProvider)
  const epic = {
    ...appContext.epic,
    library: library.filter((item) => item.runner === 'legendary')
  }
  const gog = {
    ...appContext.gog,
    library: library.filter((item) => item.runner === 'gog')
  }
  const steam = {
    ...appContext.steam,
    library: library.filter((item) => item.runner === 'steam')
  }
  return (
    <ContextProvider.Provider
      value={{
        ...appContext,
        epic,
        gog,
        steam,
        gameUpdates: updates,
        libraryStatus
      }}
    >
      {children}
    </ContextProvider.Provider>
  )
}

function SidebarFrame({ children }: { children: React.ReactNode }) {
  return <div style={{ display: 'flex', minHeight: '100vh' }}>{children}</div>
}

const activeDownload: GameStatus = {
  appName: 'other',
  status: 'installing',
  runner: 'gog'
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

export const PendingUpdates: Story = {
  render: () => (
    <WithSidebarState updates={allUpdates}>
      <SidebarFrame>
        <Sidebar />
      </SidebarFrame>
    </WithSidebarState>
  ),
  play: async ({ canvasElement }) => {
    const indicator = canvasElement.querySelector(
      '.Sidebar__itemIndicator'
    ) as HTMLElement
    await expect(indicator).not.toBeNull()
    await expect(indicator.getAttribute('aria-label')).toBe(
      '3 game updates available'
    )
    await expect(indicator.textContent).toBe('3')
    await expect(canvasElement.querySelector('.Sidebar__itemBadge')).toBeNull()
  }
}

export const PendingUpdatesActiveItem: Story = {
  render: () => (
    <WithSidebarState updates={allUpdates}>
      <Navigate to="/download-manager" replace />
      <SidebarFrame>
        <Sidebar />
      </SidebarFrame>
    </WithSidebarState>
  ),
  play: async ({ canvas }) => {
    const downloads = canvas.getByRole('link', { name: /Downloads/ })
    await expect(downloads).toHaveClass('active')
    await expect(
      downloads.querySelector('.Sidebar__itemIndicator')
    ).not.toBeNull()
  }
}

export const PendingUpdatesHover: Story = {
  render: () => (
    <WithSidebarState updates={allUpdates}>
      <SidebarFrame>
        <Sidebar />
      </SidebarFrame>
    </WithSidebarState>
  ),
  play: async ({ canvas }) => {
    const downloads = canvas.getByRole('link', { name: /Downloads/ })
    await userEvent.hover(downloads)
    await expect(
      downloads.querySelector('.Sidebar__itemIndicator')
    ).not.toBeNull()
  }
}

export const PendingAndActiveDownloads: Story = {
  render: () => (
    <WithSidebarState updates={allUpdates} libraryStatus={[activeDownload]}>
      <SidebarFrame>
        <Sidebar />
      </SidebarFrame>
    </WithSidebarState>
  ),
  play: async ({ canvasElement }) => {
    const item = canvasElement.querySelector(
      '[data-tour="sidebar-downloads"]'
    ) as HTMLElement
    const indicator = item.querySelector('.Sidebar__itemIndicator')
    const badge = item.querySelector('.Sidebar__itemBadge')
    await expect(indicator?.textContent).toBe('3')
    await expect(badge?.textContent).toBe('1')
  }
}

export const ActiveDownloadsOnly: Story = {
  render: () => (
    <WithSidebarState libraryStatus={[activeDownload]}>
      <SidebarFrame>
        <Sidebar />
      </SidebarFrame>
    </WithSidebarState>
  ),
  play: async ({ canvasElement }) => {
    await expect(
      canvasElement.querySelector('.Sidebar__itemIndicator')
    ).toBeNull()
    await expect(
      canvasElement.querySelector(
        '[data-tour="sidebar-downloads"] .Sidebar__itemBadge'
      )?.textContent
    ).toBe('1')
  }
}

export const NoUpdatesNoActiveDownloads: Story = {
  render: () => (
    <WithSidebarState>
      <SidebarFrame>
        <Sidebar />
      </SidebarFrame>
    </WithSidebarState>
  ),
  play: async ({ canvasElement }) => {
    const item = canvasElement.querySelector('[data-tour="sidebar-downloads"]')
    await expect(item?.querySelector('.Sidebar__itemIndicator')).toBeNull()
    await expect(item?.querySelector('.Sidebar__itemBadge')).toBeNull()
  }
}

function collapsedStory(width: string): Story {
  return {
    beforeEach: () => {
      localStorage.setItem('sidebar-width', width)
      return () => localStorage.removeItem('sidebar-width')
    },
    render: () => (
      <WithSidebarState updates={allUpdates} libraryStatus={[activeDownload]}>
        <SidebarFrame>
          <Sidebar />
        </SidebarFrame>
      </WithSidebarState>
    ),
    play: async ({ canvasElement }) => {
      const sidebar = canvasElement.querySelector('.Sidebar')
      await expect(sidebar).toHaveClass('collapsed')
      const item = canvasElement.querySelector(
        '[data-tour="sidebar-downloads"]'
      ) as HTMLElement
      const icon = item.querySelector('.Sidebar__itemIcon') as HTMLElement
      const indicator = item.querySelector(
        '.Sidebar__itemIndicator'
      ) as HTMLElement
      const count = indicator.querySelector(
        '.Sidebar__itemIndicatorCount'
      ) as HTMLElement
      const svg = indicator.querySelector('svg') as SVGElement
      const badge = item.querySelector('.Sidebar__itemBadge') as HTMLElement
      await expect(indicator).not.toBeNull()
      await expect(getComputedStyle(count).display).toBe('none')
      await expect(getComputedStyle(svg).display).toBe('none')
      const indicatorStyle = getComputedStyle(indicator)
      await expect(indicatorStyle.width).toBe('6px')
      await expect(indicatorStyle.height).toBe('6px')
      await expect(
        parseFloat(indicatorStyle.borderTopLeftRadius)
      ).toBeGreaterThanOrEqual(3)
      await expect(indicatorStyle.backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
      const indicatorRect = indicator.getBoundingClientRect()
      const iconRect = icon.getBoundingClientRect()
      const badgeRect = badge.getBoundingClientRect()
      const itemRect = item.getBoundingClientRect()
      await expect(indicatorRect.width).toBeCloseTo(6, 1)
      await expect(indicatorRect.height).toBeCloseTo(6, 0)
      // centered under the icon horizontally (LTR and RTL)
      await expect(
        Math.abs(
          (indicatorRect.left + indicatorRect.right) / 2 -
            (iconRect.left + iconRect.right) / 2
        )
      ).toBeLessThanOrEqual(0.5)
      // 2px below the icon and 2px above the item base
      await expect(indicatorRect.top).toBeGreaterThanOrEqual(
        iconRect.bottom + 2
      )
      await expect(
        Math.abs(itemRect.bottom - indicatorRect.bottom - 2)
      ).toBeLessThanOrEqual(0.5)
      // no intersection with the accent badge
      await expect(
        indicatorRect.top >= badgeRect.bottom + 12 ||
          indicatorRect.bottom <= badgeRect.top - 12
      ).toBe(true)
    }
  }
}

export const Collapsed60WithIndicatorAndBadge: Story = collapsedStory('60')

export const Collapsed72WithIndicatorAndBadge: Story = collapsedStory('72')

export const Collapsed60RtlWithIndicatorAndBadge: Story = {
  ...collapsedStory('60'),
  globals: { direction: 'rtl' }
}
