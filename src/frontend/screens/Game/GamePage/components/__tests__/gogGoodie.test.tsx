/**
 * @jest-environment jsdom
 */
import React from 'react'
import { render, screen } from '@testing-library/react'
import { GameInfo, InstallProgress } from 'common/types'
import { GameContextType } from 'frontend/types'
import GameContext from '../../../GameContext'
import MainButton from '../MainButton'
import GameStatus from '../GameStatus'

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => fallback ?? key
  })
}))

jest.mock('frontend/helpers', () => ({
  getProgress: () => 0
}))

jest.mock('react-router-dom', () => ({
  Link: ({ children }: { children?: unknown }) => children
}))

const mockReact = React

jest.mock('frontend/components/UI', () => ({
  Button: ({
    children,
    icon,
    variant,
    size,
    fullWidth,
    ...props
  }: React.ComponentProps<'button'> & {
    icon?: React.ReactNode
    variant?: string
    size?: string
    fullWidth?: boolean
  }) => {
    void icon
    void variant
    void size
    void fullWidth

    return mockReact.createElement(
      'button',
      { type: 'button', ...props },
      children
    )
  },
  Icon: () => null,
  ProgressBar: () => null
}))

const baseIs: GameContextType['is'] = {
  installing: false,
  importing: false,
  installingWinetricksPackages: false,
  installingRedist: false,
  launching: false,
  linux: false,
  linuxNative: false,
  mac: false,
  macNative: false,
  moving: false,
  native: false,
  notAvailable: false,
  notInstallable: true,
  notSupportedGame: false,
  playing: false,
  queued: false,
  reparing: false,
  sideloaded: false,
  syncing: false,
  uninstalling: false,
  updating: false,
  win: false,
  notPlayableOffline: false
}

const progress: InstallProgress = { eta: '', percent: 0 }

const value: GameContextType = {
  appName: 'gog-game',
  runner: 'gog',
  gameInfo: {
    app_name: 'gog-game',
    runner: 'gog',
    is_installed: false
  } as GameInfo,
  gameExtraInfo: null,
  gameSettings: null,
  gameInstallInfo: null,
  is: baseIs,
  status: undefined,
  wikiInfo: null
}

describe('GOG goodie stays unchanged', () => {
  it('keeps the not installable button', () => {
    render(
      <GameContext.Provider value={value}>
        <MainButton
          gameInfo={value.gameInfo as GameInfo}
          handlePlay={jest.fn()}
          handleInstall={jest.fn()}
        />
      </GameContext.Provider>
    )

    expect(screen.getByRole('button', { name: 'Not installable' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('keeps the gog-goodie status copy', () => {
    render(
      <GameContext.Provider value={value}>
        <GameStatus gameInfo={value.gameInfo as GameInfo} progress={progress} />
      </GameContext.Provider>
    )

    expect(
      screen.getByText(/Check downloadable content on https:\/\/gog\.com/)
    ).toBeTruthy()
  })
})
