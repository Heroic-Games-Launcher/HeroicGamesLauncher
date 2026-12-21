/**
 * @jest-environment jsdom
 */
import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { GameInfo } from 'common/types'
import { ContextType, GameContextType } from 'frontend/types'
import ContextProvider from 'frontend/state/ContextProvider'
import GameContext from '../../GameContext'
import GamesSubmenu from '../index'

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => fallback ?? key
  })
}))

const mockOpenGameSettingsModal = jest.fn()

jest.mock('frontend/state/GlobalStateV2', () => ({
  __esModule: true,
  default: {
    keys: () => ({
      openGameCategoriesModal: jest.fn(),
      openGameSettingsModal: mockOpenGameSettingsModal
    })
  }
}))

jest.mock('frontend/helpers', () => ({
  createNewWindow: jest.fn()
}))

jest.mock('frontend/helpers/library', () => ({
  repair: jest.fn()
}))

jest.mock('common/steamPrefix', () => ({
  steamCompatdataPrefix: jest.fn(() => '/tmp/prefix')
}))

jest.mock('frontend/components/UI/UninstallModal', () => () => null)
jest.mock('../SteamMoveModal', () => () => null)

const mockReact = React

jest.mock('frontend/components/UI', () => ({
  MenuItem: ({
    children,
    onClick
  }: {
    children?: React.ReactNode
    onClick?: () => void
  }) =>
    mockReact.createElement(
      'button',
      { type: 'button', role: 'menuitem', onClick },
      children
    ),
  Icon: () => null
}))

const gameInfo = {
  app_name: 'test-game',
  runner: 'gog',
  title: 'Test game',
  art_cover: '',
  art_square: '',
  install: {},
  is_installed: false,
  canRunOffline: true,
  is_linux_native: false
} as GameInfo

const makeIs = (
  overrides: Partial<GameContextType['is']> = {}
): GameContextType['is'] => ({
  installing: false,
  importing: false,
  installingWinetricksPackages: false,
  installingRedist: false,
  launching: false,
  linux: true,
  linuxNative: false,
  mac: false,
  macNative: false,
  moving: false,
  native: false,
  notAvailable: false,
  notInstallable: false,
  notSupportedGame: false,
  playing: false,
  queued: false,
  reparing: false,
  sideloaded: false,
  syncing: false,
  uninstalling: false,
  updating: false,
  win: false,
  notPlayableOffline: false,
  ...overrides
})

const renderMenu = (
  isInstalled: boolean,
  isNative: boolean,
  wineType: 'wine' | 'crossover' = 'wine',
  options: { runner?: GameInfo['runner']; gameInfo?: GameInfo } = {}
) => {
  const menuGameInfo = options.gameInfo ?? gameInfo
  const menuRunner = options.runner ?? menuGameInfo.runner
  const showDialogModal = jest.fn()
  const context = {
    refresh: jest.fn(),
    platform: 'linux',
    libraryStatus: [],
    showDialogModal
  } as unknown as ContextType

  const gameContext = {
    is: makeIs({ native: isNative }),
    gameSettings: {
      winePrefix: '/tmp/wine-prefix',
      wineVersion: {
        bin: '/usr/bin/wine',
        name: 'Wine',
        type: wineType
      }
    }
  } as unknown as GameContextType

  return {
    ...render(
      <ContextProvider.Provider value={context}>
        <GameContext.Provider value={gameContext}>
          <GamesSubmenu
            appName={menuGameInfo.app_name}
            isInstalled={isInstalled}
            title={menuGameInfo.title}
            storeUrl=""
            runner={menuRunner}
            handleUpdate={jest.fn()}
            handleChangeLog={jest.fn()}
            disableUpdate={false}
            gameInfo={menuGameInfo}
          />
        </GameContext.Provider>
      </ContextProvider.Provider>
    ),
    showDialogModal
  }
}

beforeEach(() => {
  Object.assign(window, {
    api: {
      isAddedToSteam: jest.fn().mockResolvedValue(false),
      shortcutsExists: jest.fn().mockResolvedValue(false),
      getWikiGameInfo: jest.fn().mockResolvedValue(null)
    }
  })
})

describe('GamesSubmenu Wine prefix entry', () => {
  it('is hidden for a game that is not installed', () => {
    renderMenu(false, false)

    expect(screen.queryByText('Browse Wine prefix')).toBeNull()
  })

  it('is shown for an installed non-native game', () => {
    renderMenu(true, false)

    expect(screen.getByText('Browse Wine prefix')).toBeTruthy()
  })

  it('is hidden for an installed native game', () => {
    renderMenu(true, true)

    expect(screen.queryByText('Browse Wine prefix')).toBeNull()
  })

  it('is hidden for an installed CrossOver game', () => {
    renderMenu(true, false, 'crossover')

    expect(screen.queryByText('Browse Wine prefix')).toBeNull()
  })
})

describe('GamesSubmenu Edit entry', () => {
  it('opens Game settings on the Edit tab for a sideloaded game', () => {
    mockOpenGameSettingsModal.mockReset()
    const sideloadGame = {
      ...gameInfo,
      app_name: 'sideload-1',
      runner: 'sideload',
      title: 'Sideloaded game',
      is_installed: true
    } as GameInfo
    renderMenu(true, false, 'wine', {
      runner: 'sideload',
      gameInfo: sideloadGame
    })

    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit app/game' }))

    expect(mockOpenGameSettingsModal).toHaveBeenCalledTimes(1)
    expect(mockOpenGameSettingsModal).toHaveBeenCalledWith(sideloadGame, 'edit')
  })

  it('opens Game settings on the Edit tab for store games', () => {
    mockOpenGameSettingsModal.mockReset()
    const storeGame = {
      ...gameInfo,
      app_name: 'gog-1',
      runner: 'gog',
      title: 'A GOG game',
      is_installed: true
    } as GameInfo
    const { showDialogModal } = renderMenu(true, false, 'wine', {
      runner: 'gog',
      gameInfo: storeGame
    })

    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit game' }))

    expect(mockOpenGameSettingsModal).toHaveBeenCalledTimes(1)
    expect(mockOpenGameSettingsModal).toHaveBeenCalledWith(storeGame, 'edit')
    expect(showDialogModal).not.toHaveBeenCalled()
  })
})
