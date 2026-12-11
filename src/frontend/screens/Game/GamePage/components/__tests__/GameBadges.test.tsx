/**
 * @jest-environment jsdom
 */
import React from 'react'
import { render, screen } from '@testing-library/react'
import { GameInfo } from 'common/types'
import GameBadges from '../GameBadges'

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => fallback ?? key
  })
}))

const mockReact = React

jest.mock('frontend/components/UI', () => ({
  Badge: ({ children }: { children?: React.ReactNode }) =>
    mockReact.createElement('span', null, children)
}))

const makeGame = (overrides: Partial<GameInfo> = {}): GameInfo =>
  ({
    app_name: 'game',
    runner: 'itchio',
    title: 'Game',
    art_cover: '',
    art_square: '',
    install: {},
    is_installed: false,
    canRunOffline: true,
    ...overrides
  }) as GameInfo

const renderBadges = (gameInfo: GameInfo) =>
  render(
    <GameBadges
      gameInfo={gameInfo}
      genres={[]}
      runner={gameInfo.runner}
      extraInfo={null}
    />
  )

describe('GameBadges platform badges', () => {
  it('shows every offered platform for an uninstalled itch.io game', () => {
    renderBadges(makeGame({ availablePlatforms: ['linux', 'Mac', 'Windows'] }))

    expect(screen.getByText('Linux')).toBeTruthy()
    expect(screen.getByText('macOS')).toBeTruthy()
    expect(screen.getByText('Windows')).toBeTruthy()
  })

  it('shows only Linux for an itch.io Linux-only game', () => {
    renderBadges(makeGame({ availablePlatforms: ['linux'] }))

    expect(screen.getByText('Linux')).toBeTruthy()
    expect(screen.queryByText('Windows')).toBeNull()
  })

  it('shows only Windows for an itch.io Windows-only game', () => {
    renderBadges(makeGame({ availablePlatforms: ['Windows'] }))

    expect(screen.getByText('Windows')).toBeTruthy()
    expect(screen.queryByText('Linux')).toBeNull()
  })

  it('shows the installed platform instead of the offered list', () => {
    renderBadges(
      makeGame({
        install: { platform: 'Mac' },
        is_installed: true,
        availablePlatforms: ['linux', 'Windows']
      })
    )

    expect(screen.getByText('macOS')).toBeTruthy()
    expect(screen.queryByText('Linux')).toBeNull()
    expect(screen.queryByText('Windows')).toBeNull()
  })

  it('keeps the old single Windows badge when the store has no platform list', () => {
    renderBadges(makeGame({ runner: 'gog' }))

    expect(screen.getByText('Windows')).toBeTruthy()
    expect(screen.queryByText('Linux')).toBeNull()
  })
})
