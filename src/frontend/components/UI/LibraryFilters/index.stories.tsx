import { ReactNode, useContext } from 'react'
import { expect } from 'storybook/test'
import type { Meta, StoryObj } from '@storybook/react-vite'

import LibraryContext from 'frontend/screens/Library/LibraryContext'
import ContextProvider from 'frontend/state/ContextProvider'
import type { GameInfo } from 'common/types'
import type { LibraryContextType } from 'frontend/types'

import LibraryFilters from '.'

function WithFilters({
  filters,
  children
}: {
  filters: Partial<LibraryContextType>
  children: ReactNode
}) {
  const libraryContext = useContext(LibraryContext)

  return (
    <LibraryContext.Provider value={{ ...libraryContext, ...filters }}>
      {children}
    </LibraryContext.Provider>
  )
}

function WithItchioLibrary({
  games,
  username = 'itchio-player',
  filters,
  children
}: {
  games: GameInfo[]
  username?: string
  filters?: Partial<LibraryContextType>
  children: ReactNode
}) {
  const appContext = useContext(ContextProvider)

  return (
    <ContextProvider.Provider
      value={{
        ...appContext,
        itchio: { ...appContext.itchio, username, library: games }
      }}
    >
      <WithFilters filters={filters ?? {}}>{children}</WithFilters>
    </ContextProvider.Provider>
  )
}

function itchioGame(
  source?: GameInfo['itchio_source'],
  classification?: GameInfo['itchio_classification'],
  status?: GameInfo['itchio_status']
): GameInfo {
  return {
    app_name: `itchio-${source ?? 'item'}-${classification ?? 'game'}-${status ?? 'none'}`,
    runner: 'itchio',
    title: 'Itch.io game',
    itchio_source: source,
    itchio_classification: classification,
    itchio_status: status
  } as GameInfo
}

const meta = {
  title: 'Patterns/LibraryFilters',
  component: LibraryFilters,
  parameters: {
    docs: {
      description: {
        component:
          'The library filter dropdown: stores, platforms and the quick toggles for favourites, hidden, installed-only and itch.io category visibility. The pill shows how many filters are active.'
      }
    }
  }
} satisfies Meta<typeof LibraryFilters>

export default meta

type Story = StoryObj<typeof meta>

export const Collapsed: Story = {}

export const Expanded: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: /Filters/ }))

    await expect(canvasElement.querySelector('.dropdown')).toHaveClass(
      'expanded'
    )
  }
}

export const ShowsActiveFilterCount: Story = {
  render: () => (
    <WithFilters
      filters={{
        storesFilters: {
          legendary: true,
          gog: true,
          nile: true,
          sideload: false,
          zoom: true,
          itchio: true,
          steam: true,
          'humble-bundle': true
        },
        platformsFilters: {
          win: true,
          linux: true,
          mac: true,
          browser: false
        },
        showFavourites: true,
        showInstalledOnly: true
      }}
    >
      <LibraryFilters />
    </WithFilters>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText('4 filters applied')).toHaveTextContent(
      '4'
    )
  }
}

export const HidesBadgeWithoutFilters: Story = {
  play: async ({ canvas }) => {
    await expect(
      canvas.queryByLabelText(/filters applied/)
    ).not.toBeInTheDocument()
  }
}

export const ShowsItchioCategoryFilters: Story = {
  render: () => (
    <WithItchioLibrary
      games={[
        itchioGame('owned', 'game', 'owned'),
        itchioGame('bundle', 'game', 'owned'),
        itchioGame('owned', 'game', 'free'),
        itchioGame('owned', 'tool', 'owned')
      ]}
      filters={{
        showItchioBundles: true,
        showFreeGames: true,
        showItchioSoftware: true
      }}
    >
      <LibraryFilters />
    </WithItchioLibrary>
  ),
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByLabelText('3 filters applied')).toHaveTextContent(
      '3'
    )

    await userEvent.click(canvas.getByRole('button', { name: /Filters/ }))

    await expect(
      canvas.getByRole('checkbox', { name: 'Show itch.io bundles' })
    ).toBeChecked()
    await expect(
      canvas.getByRole('checkbox', { name: 'Show Free Games' })
    ).toBeChecked()
    await expect(
      canvas.getByRole('checkbox', { name: 'Itch.io Software & Assets' })
    ).toBeChecked()
  }
}

export const HidesUnavailableItchioCategoryFilters: Story = {
  render: () => (
    <WithItchioLibrary
      games={[itchioGame('owned', 'game', 'owned')]}
      filters={{
        showItchioBundles: true,
        showFreeGames: true,
        showItchioSoftware: true
      }}
    >
      <LibraryFilters />
    </WithItchioLibrary>
  ),
  play: async ({ canvas, userEvent }) => {
    await expect(
      canvas.queryByLabelText(/filters applied/)
    ).not.toBeInTheDocument()

    await userEvent.click(canvas.getByRole('button', { name: /Filters/ }))

    await expect(
      canvas.queryByRole('checkbox', { name: 'Show itch.io bundles' })
    ).not.toBeInTheDocument()
    await expect(
      canvas.queryByRole('checkbox', { name: 'Show Free Games' })
    ).not.toBeInTheDocument()
    await expect(
      canvas.queryByRole('checkbox', { name: 'Itch.io Software & Assets' })
    ).not.toBeInTheDocument()
  }
}

export const HidesItchioCategoryFiltersWithoutUsername: Story = {
  render: () => (
    <WithItchioLibrary
      username=""
      games={[
        itchioGame('bundle', 'game', 'owned'),
        itchioGame('owned', 'game', 'free'),
        itchioGame('owned', 'tool', 'owned')
      ]}
    >
      <LibraryFilters />
    </WithItchioLibrary>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: /Filters/ }))

    await expect(
      canvas.queryByRole('checkbox', { name: 'Show itch.io bundles' })
    ).not.toBeInTheDocument()
    await expect(
      canvas.queryByRole('checkbox', { name: 'Show Free Games' })
    ).not.toBeInTheDocument()
    await expect(
      canvas.queryByRole('checkbox', { name: 'Itch.io Software & Assets' })
    ).not.toBeInTheDocument()
  }
}
