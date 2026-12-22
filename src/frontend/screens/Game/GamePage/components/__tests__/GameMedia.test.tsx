/**
 * @jest-environment jsdom
 */
import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { GameInfo } from 'common/types'
import { GameContextType } from 'frontend/types'
import GameContext from '../../../GameContext'
import { createNewWindow } from 'frontend/helpers'
import GameMedia from '../GameMedia'

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, fallback?: string) => fallback ?? _key
  })
}))

jest.mock('frontend/helpers', () => ({
  createNewWindow: jest.fn()
}))

const mockReact = React

jest.mock('frontend/components/UI', () => ({
  Carousel: ({ badge }: { badge?: React.ReactNode }) =>
    mockReact.createElement('div', null, badge),
  StoreBadge: () => mockReact.createElement('span', { 'data-testid': 'badge' })
}))

const makeGame = (overrides: Partial<GameInfo> = {}): GameInfo =>
  ({
    app_name: 'game',
    runner: 'gog',
    title: 'Game',
    art_cover: '',
    art_square: '',
    install: {},
    is_installed: false,
    canRunOffline: true,
    ...overrides
  }) as GameInfo

const LocationDisplay = () => {
  const location = useLocation()
  return <div data-testid="location">{location.pathname + location.search}</div>
}

const renderMedia = (
  gameInfo: GameInfo,
  gameExtraInfo: GameContextType['gameExtraInfo'] = null
) => {
  const gameContext = {
    runner: gameInfo.runner,
    gameExtraInfo
  } as unknown as GameContextType

  return render(
    <MemoryRouter initialEntries={['/game']}>
      <GameContext.Provider value={gameContext}>
        <Routes>
          <Route path="/game" element={<GameMedia gameInfo={gameInfo} />} />
          <Route path="/store-page" element={<LocationDisplay />} />
        </Routes>
      </GameContext.Provider>
    </MemoryRouter>
  )
}

describe('GameMedia store badge', () => {
  beforeEach(() => {
    jest.mocked(createNewWindow).mockClear()
  })

  it('opens the store page in the store webview instead of an external window', () => {
    const storeUrl = 'https://store.steampowered.com/app/123/Game/'
    renderMedia(makeGame({ store_url: storeUrl }))

    fireEvent.click(screen.getByRole('button', { name: 'Open game page' }))

    expect(createNewWindow).not.toHaveBeenCalled()
    expect(screen.getByTestId('location').textContent).toBe(
      `/store-page?store-url=${encodeURIComponent(storeUrl)}`
    )
  })

  it('uses the store url from the game extra info when available', () => {
    const storeUrl = 'https://www.gog.com/game/test_game'
    renderMedia(makeGame(), { storeUrl } as GameContextType['gameExtraInfo'])

    fireEvent.click(screen.getByRole('button', { name: 'Open game page' }))

    expect(createNewWindow).not.toHaveBeenCalled()
    expect(screen.getByTestId('location').textContent).toBe(
      `/store-page?store-url=${encodeURIComponent(storeUrl)}`
    )
  })
})
