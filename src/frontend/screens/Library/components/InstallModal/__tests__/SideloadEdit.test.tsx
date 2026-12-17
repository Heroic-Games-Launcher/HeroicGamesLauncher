/**
 * @jest-environment jsdom
 */
import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { GameInfo, InstallPlatform } from 'common/types'
import { ContextType } from 'frontend/types'
import ContextProvider from 'frontend/state/ContextProvider'
import { getGameInfo } from 'frontend/helpers'
import { InstallGameWrapper } from '../index'

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => fallback ?? key,
    i18n: { language: 'en' }
  }),
  Trans: ({ children }: { children?: React.ReactNode }) =>
    React.createElement('span', null, children)
}))

jest.mock('react-router-dom', () => ({
  useNavigate: () => jest.fn(),
  NavLink: ({ children }: { children?: React.ReactNode }) =>
    React.createElement('span', null, children)
}))

jest.mock('axios', () => ({
  __esModule: true,
  default: { get: jest.fn().mockResolvedValue({ status: 200, data: '' }) }
}))

let mockModalState: Record<string, unknown> = {}

jest.mock('frontend/state/InstallGameModal', () => ({
  useInstallGameModal: () => mockModalState,
  closeInstallGameModal: jest.fn()
}))

jest.mock('frontend/helpers', () => ({
  getGameInfo: jest.fn(),
  getGameSettings: jest.fn(),
  writeConfig: jest.fn(),
  removeSpecialcharacters: (value: string) => value
}))

jest.mock('frontend/components/UI/Modal', () => {
  const Stub = ({ children }: { children?: React.ReactNode }) =>
    React.createElement('div', null, children)
  return { Modal: Stub, ModalContent: Stub, ModalFooter: Stub }
})

// Not part of the sideload edit flow, and they pull in frontend stores.
jest.mock('../DownloadDialog', () => ({
  __esModule: true,
  default: () => null
}))
jest.mock('../ImportDialog', () => ({ __esModule: true, default: () => null }))
jest.mock('../ThirdPartyDialog', () => ({
  __esModule: true,
  default: () => null
}))

const makeGameInfo = (platform: InstallPlatform): GameInfo =>
  ({
    app_name: 'sideload-1',
    runner: 'sideload',
    title: 'Sideloaded game',
    art_cover: '',
    art_square: 'https://example.com/cover.png',
    install: { executable: '/games/game', platform },
    is_installed: true,
    canRunOffline: true
  }) as GameInfo

const renderEdit = (platform: InstallPlatform) => {
  const gameInfo = makeGameInfo(platform)
  ;(getGameInfo as jest.Mock).mockResolvedValue(gameInfo)

  mockModalState = {
    isOpen: true,
    appName: gameInfo.app_name,
    runner: 'sideload',
    gameInfo,
    action: 'install'
  }

  const context = {
    platform: 'linux',
    isLinuxArm: false,
    isRTL: false,
    refreshLibrary: jest.fn(),
    showDialogModal: jest.fn()
  } as unknown as ContextType

  return render(
    <ContextProvider.Provider value={context}>
      <InstallGameWrapper />
    </ContextProvider.Provider>
  )
}

beforeEach(() => {
  Object.assign(window, {
    platform: 'linux',
    api: {
      steamgriddb: { hasApiKey: jest.fn().mockResolvedValue(true) },
      getAlternativeWine: jest.fn().mockResolvedValue([]),
      addNewApp: jest.fn(),
      logError: jest.fn()
    }
  })
})

const goToFinish = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))
}

const finishButton = () => screen.getByRole('button', { name: 'Finish' })

describe('editing a sideloaded game', () => {
  it('shows the Linux platform the game was added with and enables Finish', async () => {
    renderEdit('linux')

    expect(await screen.findByText('Linux')).toBeTruthy()
    // The entry info has loaded once the stored title is in the form.
    await screen.findByDisplayValue('Sideloaded game')

    goToFinish()

    expect(finishButton()).toHaveProperty('disabled', false)
  })

  it('keeps a Windows entry on Windows and enables Finish without a Wine pick', async () => {
    renderEdit('Windows')

    expect(await screen.findByText('Windows')).toBeTruthy()
    await screen.findByDisplayValue('Sideloaded game')

    goToFinish()

    expect(finishButton()).toHaveProperty('disabled', false)
  })
})
