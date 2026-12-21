/**
 * @jest-environment jsdom
 */
import React from 'react'
import '@testing-library/jest-dom'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { GameInfo } from 'common/types'
import type { ContextType } from 'frontend/types'
import ContextProvider from 'frontend/state/ContextProvider'
import LibraryContext from 'frontend/screens/Library/LibraryContext'
import GameCard from '..'

const mockOpenGameSettingsModal = jest.fn()
const mockShowDialogModal = jest.fn()

jest.mock('react-i18next', () => {
  const t = (key: string, fallback?: string) =>
    typeof fallback === 'string' ? fallback : key
  return { useTranslation: () => ({ t }) }
})

jest.mock('react-router-dom', () => ({
  useNavigate: () => jest.fn(),
  Link: ({
    children,
    ...props
  }: {
    children?: React.ReactNode
    [key: string]: unknown
  }) => React.createElement('a', props, children)
}))

jest.mock('frontend/helpers', () => ({
  getGameInfo: jest.fn().mockResolvedValue(null),
  getProgress: jest.fn(() => 0),
  getStoreName: jest.fn(() => 'Sideload'),
  sendKill: jest.fn()
}))

jest.mock('frontend/helpers/library', () => ({
  install: jest.fn(),
  launch: jest.fn(),
  updateGame: jest.fn()
}))

jest.mock('frontend/helpers/hiddenGames', () => ({
  isGameHidden: jest.fn(() => false),
  isHiddenByDefault: jest.fn(() => false)
}))

jest.mock('frontend/state/GlobalStateV2', () => ({
  __esModule: true,
  default: {
    keys: () => ({
      openGameSettingsModal: mockOpenGameSettingsModal,
      openGameLogsModal: jest.fn(),
      openGameCategoriesModal: jest.fn()
    })
  }
}))

jest.mock('frontend/components/UI', () => ({
  Badge: ({ children }: { children?: React.ReactNode }) =>
    React.createElement('span', null, children),
  CachedImage: () => React.createElement('img', { alt: '' }),
  GameActionButton: () => React.createElement('button', { type: 'button' }),
  Icon: () => null,
  StoreBadge: () => null,
  SvgButton: ({ children }: { children?: React.ReactNode }) =>
    React.createElement('button', { type: 'button' }, children),
  Tooltip: ({ children }: { children?: React.ReactNode }) => children
}))

jest.mock('frontend/components/UI/CloudSyncStatus', () => () => null)
jest.mock('frontend/components/UI/UninstallModal', () => () => null)

jest.mock('frontend/hooks/hasProgress', () => ({
  hasProgress: () => [0, undefined]
}))

jest.mock('frontend/hooks/hasStatus', () => ({
  hasStatus: () => ({ status: undefined, folder: '', label: '' })
}))

jest.mock('frontend/state/DisplayUnits', () => ({
  useDisplayUnits: () => 'decimal'
}))

jest.mock('frontend/screens/Library/components/ContextMenu', () => ({
  __esModule: true,
  default: ({
    children,
    items
  }: {
    children?: React.ReactNode
    items: Array<{ label: string; onclick: () => void; show: boolean }>
  }) =>
    React.createElement(
      'div',
      null,
      children,
      items
        .filter((item) => item.show)
        .map((item) =>
          React.createElement(
            'button',
            {
              key: item.label,
              type: 'button',
              onClick: item.onclick
            },
            item.label
          )
        )
    )
}))

const makeGameInfo = (overrides: Partial<GameInfo> = {}): GameInfo => ({
  app_name: 'sideload-1',
  runner: 'sideload',
  title: 'Sideloaded game',
  art_square: 'https://example.com/square.png',
  art_cover: 'https://example.com/hero.png',
  install: {
    executable: 'C:\\Games\\game.exe',
    platform: 'Windows',
    install_path: 'C:\\Games'
  },
  is_installed: true,
  canRunOffline: true,
  ...overrides
})

function renderCard(gameInfo = makeGameInfo()) {
  const context = {
    hiddenGames: { list: [], shown: [], add: jest.fn(), remove: jest.fn() },
    favouriteGames: { list: [], shown: [], add: jest.fn(), remove: jest.fn() },
    showDialogModal: mockShowDialogModal,
    activeController: '',
    connectivity: { status: 'online', retryIn: 0 }
  } as unknown as ContextType

  const view = render(
    <ContextProvider.Provider value={context}>
      <LibraryContext.Provider
        value={
          {
            layout: 'grid'
          } as never
        }
      >
        <GameCard
          buttonClick={jest.fn()}
          hasUpdate={false}
          isRecent={false}
          justPlayed={false}
          gameInfo={gameInfo}
        />
      </LibraryContext.Provider>
    </ContextProvider.Provider>
  )

  act(() => {
    window.dispatchEvent(
      new CustomEvent('visible-cards', {
        detail: { appNames: [gameInfo.app_name] }
      })
    )
  })

  return view
}

beforeEach(() => {
  mockOpenGameSettingsModal.mockReset()
  mockShowDialogModal.mockReset()
})

describe('GameCard Edit entry', () => {
  it('opens Game settings on the Edit tab for a sideloaded executable', () => {
    const gameInfo = makeGameInfo()
    renderCard(gameInfo)

    fireEvent.click(screen.getByRole('button', { name: 'Edit App/Game' }))

    expect(mockOpenGameSettingsModal).toHaveBeenCalledTimes(1)
    expect(mockOpenGameSettingsModal).toHaveBeenCalledWith(gameInfo, 'edit')
    expect(mockShowDialogModal).not.toHaveBeenCalled()
  })

  it('opens Game settings on the Edit tab for a sideloaded Browser app', () => {
    const gameInfo = makeGameInfo({
      app_name: 'sideload-browser',
      install: { executable: '', platform: 'Browser' },
      browserUrl: 'https://example.com'
    })
    renderCard(gameInfo)

    fireEvent.click(screen.getByRole('button', { name: 'Edit App/Game' }))

    expect(mockOpenGameSettingsModal).toHaveBeenCalledWith(gameInfo, 'edit')
  })

  it('opens Game settings on the Edit tab for installed and non-installed store games', () => {
    const installed = makeGameInfo({
      app_name: 'gog-1',
      runner: 'gog',
      title: 'A GOG game',
      is_installed: true
    })
    const { unmount } = renderCard(installed)

    fireEvent.click(screen.getByRole('button', { name: 'Edit Game' }))

    expect(mockOpenGameSettingsModal).toHaveBeenCalledTimes(1)
    expect(mockOpenGameSettingsModal).toHaveBeenCalledWith(installed, 'edit')
    expect(mockShowDialogModal).not.toHaveBeenCalled()
    unmount()

    mockOpenGameSettingsModal.mockReset()
    const notInstalled = makeGameInfo({
      app_name: 'steam-1',
      runner: 'steam',
      title: 'A Steam game',
      is_installed: false
    })
    renderCard(notInstalled)

    fireEvent.click(screen.getByRole('button', { name: 'Edit Game' }))

    expect(mockOpenGameSettingsModal).toHaveBeenCalledWith(notInstalled, 'edit')
    expect(mockShowDialogModal).not.toHaveBeenCalled()
  })
})
