/**
 * @jest-environment jsdom
 */
import React, { useContext } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { faApple } from '@fortawesome/free-brands-svg-icons'

import type { SideloadPreset } from 'common/sideload_presets'
import ContextProvider from 'frontend/state/ContextProvider'
import type { ContextType } from 'frontend/types'
import SideloadDialog from '../index'

const mockReact = React
const mockNavigate = jest.fn()

const mockGameInfo = { app_name: 'added-app', runner: 'sideload' }

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => fallback ?? key
  })
}))

jest.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate
}))

jest.mock('frontend/helpers', () => ({
  getGameInfo: () => Promise.resolve(null),
  getGameSettings: () => Promise.resolve({}),
  writeConfig: () => Promise.resolve(undefined)
}))

jest.mock('frontend/components/UI', () => ({
  Alert: ({
    children,
    title
  }: {
    children?: React.ReactNode
    title?: string
  }) => mockReact.createElement('div', null, title, children),
  Stepper: ({ children }: { children?: React.ReactNode }) =>
    mockReact.createElement('div', null, children),
  ToggleSwitch: () => null
}))

jest.mock('frontend/components/UI/Modal', () => ({
  ModalContent: ({ children }: { children?: React.ReactNode }) =>
    mockReact.createElement('div', null, children),
  ModalFooter: ({ children }: { children?: React.ReactNode }) =>
    mockReact.createElement('div', null, children)
}))

jest.mock('frontend/components/UI/Button', () => ({
  __esModule: true,
  default: ({
    children,
    onClick,
    disabled
  }: {
    children?: React.ReactNode
    onClick?: () => void
    disabled?: boolean
  }) =>
    mockReact.createElement(
      'button',
      { type: 'button', onClick, disabled },
      children
    )
}))

jest.mock('frontend/components/UI/Winetricks', () => ({
  __esModule: true,
  default: () => null
}))

jest.mock('../../SideloadAdvanced', () => ({
  __esModule: true,
  default: () => null
}))

jest.mock('../steps/MetadataStep', () => ({
  __esModule: true,
  default: () => null
}))

jest.mock('../steps/ImagesStep', () => ({
  __esModule: true,
  default: () => null
}))

jest.mock('../steps/InstallationStep', () => ({
  __esModule: true,
  default: ({ handleRunExe }: { handleRunExe: () => void }) =>
    mockReact.createElement(
      'button',
      { type: 'button', onClick: handleRunExe },
      'Run installer'
    )
}))

jest.mock('../steps/PresetInstallStep', () => ({
  __esModule: true,
  default: () => null
}))

jest.mock('../steps/FinishStep', () => ({
  __esModule: true,
  default: ({ setSelectedExe }: { setSelectedExe: (value: string) => void }) =>
    mockReact.createElement(
      'button',
      {
        type: 'button',
        onClick: () => setSelectedExe('/tmp/Test.app')
      },
      'Select executable'
    )
}))

type DialogProps = React.ComponentProps<typeof SideloadDialog>

function renderDialog(
  refreshLibrary: jest.Mock,
  backdropClick: jest.Mock,
  overrides: Partial<DialogProps> = {}
) {
  function Wrapper() {
    const ctx = useContext(ContextProvider)
    return (
      <ContextProvider.Provider
        value={{
          ...ctx,
          platform: 'darwin',
          refreshLibrary:
            refreshLibrary as unknown as ContextType['refreshLibrary']
        }}
      >
        <SideloadDialog
          availablePlatforms={[
            {
              name: 'macOS',
              available: true,
              value: 'Mac',
              icon: faApple
            }
          ]}
          winePrefix="/tmp/prefix"
          crossoverBottle=""
          wineVersion={undefined}
          wineSelectionValid={true}
          platformToInstall="Mac"
          platformSelection={null}
          backdropClick={backdropClick}
          title="Test Game"
          setTitle={jest.fn()}
          {...overrides}
        />
      </ContextProvider.Provider>
    )
  }

  return render(<Wrapper />)
}

describe('SideloadDialog Finish', () => {
  let addNewApp: jest.Mock
  let writeConfig: jest.Mock
  let checkGameUpdates: jest.Mock
  let getGameInfo: jest.Mock
  let scanSideloadPresetGames: jest.Mock

  beforeEach(() => {
    addNewApp = jest.fn()
    writeConfig = jest.fn(() => Promise.resolve(undefined))
    checkGameUpdates = jest.fn(() => Promise.resolve([]))
    getGameInfo = jest.fn(() => Promise.resolve(mockGameInfo))
    scanSideloadPresetGames = jest.fn(() => Promise.resolve({ games: [] }))

    Object.defineProperty(window, 'api', {
      configurable: true,
      value: {
        steamgriddb: { hasApiKey: jest.fn(() => Promise.resolve(false)) },
        addNewApp,
        writeConfig,
        checkGameUpdates,
        getGameInfo,
        scanSideloadPresetGames,
        getSideloadPresetArtwork: jest.fn(() =>
          Promise.resolve({ square: '', hero: '' })
        ),
        downloadSideloadPresetInstaller: jest.fn(() =>
          Promise.resolve(undefined)
        ),
        runSideloadPresetInstaller: jest.fn(() =>
          Promise.resolve({ status: 'success' })
        ),
        openDialog: jest.fn(() => Promise.resolve('/tmp/installer.exe')),
        runWineCommand: jest.fn(() =>
          Promise.resolve({ stdout: '', stderr: '', code: 0 })
        ),
        detectSideloadPresetExecutable: jest.fn(() =>
          Promise.resolve('/tmp/launcher.exe')
        ),
        logError: jest.fn(),
        onPresetDownloadProgress: jest.fn(() => () => undefined)
      }
    })
    Object.defineProperty(window, 'platform', {
      configurable: true,
      value: 'darwin'
    })
  })

  it('closes and navigates to the added game without waiting for refresh or checking updates', async () => {
    const backdropClick = jest.fn()
    const refreshLibrary = jest.fn(() => new Promise<void>(() => undefined))

    renderDialog(refreshLibrary, backdropClick)

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    fireEvent.click(screen.getByRole('button', { name: 'Select executable' }))
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }))

    await waitFor(() => expect(backdropClick).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledTimes(1))

    const addedAppName = (
      addNewApp.mock.calls[0][0] as unknown as { app_name: string }
    ).app_name

    expect(addNewApp).toHaveBeenCalledTimes(1)
    expect(writeConfig).toHaveBeenCalledTimes(1)
    expect(mockNavigate).toHaveBeenCalledWith(
      `/gamepage/sideload/${addedAppName}`,
      { state: { gameInfo: mockGameInfo } }
    )
    expect(refreshLibrary).not.toHaveBeenCalled()
    expect(checkGameUpdates).not.toHaveBeenCalled()
  })

  it('runs a selected installer with waitforexitandrun', async () => {
    const backdropClick = jest.fn()
    const refreshLibrary = jest.fn(() => new Promise<void>(() => undefined))

    renderDialog(refreshLibrary, backdropClick, {
      platformToInstall: 'Windows',
      availablePlatforms: [
        { name: 'Windows', available: true, value: 'Windows', icon: faApple }
      ]
    })

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    fireEvent.click(screen.getByRole('button', { name: 'Run installer' }))

    await waitFor(() =>
      expect(window.api.runWineCommand).toHaveBeenCalledWith(
        expect.objectContaining({
          commandParts: ['/tmp/installer.exe'],
          wait: true,
          protonVerb: 'waitforexitandrun'
        })
      )
    )
  })

  it('navigates a launcher preset with autoScanGames when the scan finds games', async () => {
    const backdropClick = jest.fn()
    const refreshLibrary = jest.fn(() => new Promise<void>(() => undefined))
    const preset: SideloadPreset = {
      id: 'test-launcher',
      kind: 'launcher',
      title: 'Test Launcher',
      platforms: ['darwin'],
      artwork: { square: '', hero: '' },
      launcher: {
        installer: {
          url: 'https://example.com/installer.exe',
          fileName: 'installer.exe'
        },
        exeCandidates: ['launcher.exe']
      }
    }

    scanSideloadPresetGames.mockResolvedValue({ games: [{ id: 'game-1' }] })

    renderDialog(refreshLibrary, backdropClick, {
      preset,
      title: 'Test Launcher',
      platformToInstall: 'Windows',
      availablePlatforms: [
        { name: 'Windows', available: true, value: 'Windows', icon: faApple }
      ]
    })

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    const finishButton = await screen.findByRole('button', {
      name: 'Finish'
    })

    fireEvent.click(screen.getByRole('button', { name: 'Select executable' }))
    fireEvent.click(finishButton)

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledTimes(1))

    expect(backdropClick).toHaveBeenCalledTimes(1)
    expect(mockNavigate).toHaveBeenCalledWith(
      '/gamepage/sideload/preset-test-launcher',
      { state: { gameInfo: mockGameInfo, autoScanGames: true } }
    )
    expect(refreshLibrary).not.toHaveBeenCalled()
    expect(checkGameUpdates).not.toHaveBeenCalled()
  })

  it('allows finishing in edit mode without a valid wine selection', async () => {
    const backdropClick = jest.fn()
    const refreshLibrary = jest.fn(() => Promise.resolve())

    renderDialog(refreshLibrary, backdropClick, {
      appName: 'existing-app',
      wineSelectionValid: false,
      platformToInstall: 'Windows'
    })

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    fireEvent.click(screen.getByRole('button', { name: 'Select executable' }))

    const finishButton = screen.getByRole('button', { name: 'Finish' })
    expect(finishButton.hasAttribute('disabled')).toBe(false)

    fireEvent.click(finishButton)
    fireEvent.click(finishButton)

    await waitFor(() => expect(backdropClick).toHaveBeenCalledTimes(1))

    expect(addNewApp).toHaveBeenCalledTimes(1)
    expect(writeConfig).not.toHaveBeenCalled()
    expect(mockNavigate).not.toHaveBeenCalled()
  })

  it('closes without navigating in edit mode', async () => {
    const backdropClick = jest.fn()
    const refreshLibrary = jest.fn(() => Promise.resolve())

    renderDialog(refreshLibrary, backdropClick, {
      appName: 'existing-app'
    })

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    fireEvent.click(screen.getByRole('button', { name: 'Select executable' }))
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }))

    await waitFor(() => expect(backdropClick).toHaveBeenCalledTimes(1))

    expect(addNewApp).toHaveBeenCalledTimes(1)
    expect(writeConfig).not.toHaveBeenCalled()
    expect(mockNavigate).not.toHaveBeenCalled()
    expect(refreshLibrary).not.toHaveBeenCalled()
    expect(checkGameUpdates).not.toHaveBeenCalled()
  })
})
