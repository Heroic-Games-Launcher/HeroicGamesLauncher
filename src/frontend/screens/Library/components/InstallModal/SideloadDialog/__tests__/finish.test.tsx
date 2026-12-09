/**
 * @jest-environment jsdom
 */
import React, { useContext } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { faApple } from '@fortawesome/free-brands-svg-icons'

import ContextProvider from 'frontend/state/ContextProvider'
import type { ContextType } from 'frontend/types'
import SideloadDialog from '../index'

const mockReact = React

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => fallback ?? key
  })
}))

jest.mock('react-router-dom', () => ({
  useNavigate: () => jest.fn()
}))

jest.mock('frontend/helpers', () => ({
  getGameInfo: jest.fn(() => Promise.resolve(null)),
  getGameSettings: jest.fn(() => Promise.resolve(null)),
  writeConfig: jest.fn(() => Promise.resolve(undefined))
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
  default: () => null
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

describe('SideloadDialog Finish', () => {
  let addNewApp: jest.Mock
  let writeConfig: jest.Mock
  let checkGameUpdates: jest.Mock

  beforeEach(() => {
    addNewApp = jest.fn()
    writeConfig = jest.fn(() => Promise.resolve(undefined))
    checkGameUpdates = jest.fn(() => Promise.resolve([]))

    Object.defineProperty(window, 'api', {
      configurable: true,
      value: {
        steamgriddb: { hasApiKey: jest.fn(() => Promise.resolve(false)) },
        addNewApp,
        writeConfig,
        checkGameUpdates,
        logError: jest.fn(),
        onPresetDownloadProgress: jest.fn(() => () => undefined)
      }
    })
    Object.defineProperty(window, 'platform', {
      configurable: true,
      value: 'darwin'
    })
  })

  it('refreshes only the sideload library without checking game updates, then closes', async () => {
    const backdropClick = jest.fn()
    const refreshLibrary = jest.fn(
      async (options: Parameters<ContextType['refreshLibrary']>[0]) => {
        if (options.checkForUpdates) {
          await checkGameUpdates()
        }
      }
    )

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
          />
        </ContextProvider.Provider>
      )
    }

    render(<Wrapper />)

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    fireEvent.click(screen.getByRole('button', { name: 'Select executable' }))
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }))

    await waitFor(() => expect(backdropClick).toHaveBeenCalledTimes(1))

    expect(addNewApp).toHaveBeenCalledTimes(1)
    expect(writeConfig).toHaveBeenCalledTimes(1)
    expect(refreshLibrary).toHaveBeenCalledWith({
      library: 'sideload',
      runInBackground: true,
      checkForUpdates: false
    })
    expect(checkGameUpdates).not.toHaveBeenCalled()
  })
})
