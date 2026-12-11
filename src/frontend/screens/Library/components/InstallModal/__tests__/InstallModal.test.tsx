/**
 * @jest-environment jsdom
 */
import React from 'react'
import { render, screen } from '@testing-library/react'
import { GameInfo } from 'common/types'
import { ContextType } from 'frontend/types'
import ContextProvider from 'frontend/state/ContextProvider'
import { InstallGameWrapper } from '../index'

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => fallback ?? key,
    i18n: { language: 'en' }
  })
}))

let mockModalState: Record<string, unknown> = {}

jest.mock('frontend/state/InstallGameModal', () => ({
  useInstallGameModal: () => mockModalState,
  closeInstallGameModal: jest.fn()
}))

const mockReact = React

jest.mock('frontend/components/UI/Modal', () => ({
  Modal: ({ children }: { children?: React.ReactNode }) =>
    mockReact.createElement('div', null, children)
}))

jest.mock('../DownloadDialog', () => ({
  __esModule: true,
  default: ({
    platformToInstall,
    availablePlatforms
  }: {
    platformToInstall: string
    availablePlatforms: Array<{ value: string }>
  }) =>
    mockReact.createElement('div', {
      'data-testid': 'download-dialog',
      'data-platform': platformToInstall,
      'data-platforms': availablePlatforms.map((p) => p.value).join(',')
    })
}))

jest.mock('../ImportDialog', () => ({
  __esModule: true,
  default: () => null
}))
jest.mock('../SideloadDialog', () => ({
  __esModule: true,
  default: () => null
}))
jest.mock('../ThirdPartyDialog', () => ({
  __esModule: true,
  default: () => null
}))
jest.mock('../WineSelector', () => ({
  __esModule: true,
  default: () => null
}))

jest.mock('frontend/components/UI', () => ({
  Alert: () => null,
  SelectField: ({ children }: { children?: React.ReactNode }) =>
    mockReact.createElement('div', null, children)
}))

const gameInfo = {
  app_name: 'itchio-1',
  runner: 'itchio',
  title: 'Linux game',
  art_cover: '',
  art_square: '',
  install: {},
  is_installed: false,
  canRunOffline: true
} as GameInfo

const renderModal = (
  overrides: Partial<GameInfo>,
  runner: GameInfo['runner'] = 'itchio',
  contextOverrides: Partial<ContextType> = {}
) => {
  const context = {
    platform: 'linux',
    isLinuxArm: false,
    ...contextOverrides
  } as unknown as ContextType

  mockModalState = {
    isOpen: true,
    appName: 'itchio-1',
    runner,
    gameInfo: { ...gameInfo, ...overrides, runner },
    action: 'install'
  }

  return render(
    <ContextProvider.Provider value={context}>
      <InstallGameWrapper />
    </ContextProvider.Provider>
  )
}

beforeEach(() => {
  Object.assign(window, {
    api: {
      getAlternativeWine: jest.fn().mockResolvedValue([]),
      getExtraInfo: jest.fn().mockResolvedValue({})
    }
  })
})

const selectedPlatform = async () =>
  (await screen.findByTestId('download-dialog')).getAttribute('data-platform')

describe('InstallModal default platform', () => {
  it('defaults an itch.io game with a Linux upload to Linux but still lists Windows', async () => {
    renderModal({ is_linux_native: true })

    expect(await selectedPlatform()).toBe('linux')
    expect(
      screen.getByTestId('download-dialog').getAttribute('data-platforms')
    ).toBe('linux,Windows')
  })

  it('keeps a Linux-native GOG game on Windows with both platforms', async () => {
    renderModal({ is_linux_native: true }, 'gog')

    expect(await selectedPlatform()).toBe('Windows')
    expect(
      screen.getByTestId('download-dialog').getAttribute('data-platforms')
    ).toBe('linux,Windows')
  })

  it('defaults an itch.io game without a Linux upload to Windows', async () => {
    renderModal({ is_linux_native: false })

    expect(await selectedPlatform()).toBe('Windows')
    expect(
      screen.getByTestId('download-dialog').getAttribute('data-platforms')
    ).toBe('Windows')
  })

  it('keeps a Steam game on Windows when it has no Linux depot', async () => {
    renderModal({ is_linux_native: false }, 'steam')

    expect(await selectedPlatform()).toBe('Windows')
    expect(
      screen.getByTestId('download-dialog').getAttribute('data-platforms')
    ).toBe('Windows')
  })

  it('defaults a Linux-native itch.io game to Windows on Linux ARM', async () => {
    renderModal({ is_linux_native: true }, 'itchio', { isLinuxArm: true })

    expect(await selectedPlatform()).toBe('Windows')
    expect(
      screen.getByTestId('download-dialog').getAttribute('data-platforms')
    ).toBe('linux,Windows')
  })
})
