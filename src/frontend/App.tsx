import React, { useContext } from 'react'

import './App.css'
import {
  createHashRouter,
  Navigate,
  Outlet,
  RouterProvider,
  useLocation
} from 'react-router-dom'
import Sidebar from './components/UI/Sidebar'
import ContextProvider from './state/ContextProvider'
import { ControllerHints, Help, OfflineMessage } from './components/UI'
import DialogHandler from './components/UI/DialogHandler'
import ExternalLinkDialog from './components/UI/ExternalLinkDialog'
import WindowControls from './components/UI/WindowControls'
import classNames from 'classnames'
import { ThemeProvider, createTheme } from '@mui/material/styles'
import LogFileUploadDialog from './components/UI/LogFileUploadDialog'
import UploadedLogFilesList from './screens/Settings/sections/LogSettings/components/UploadedLogFilesList'
import { TourProvider } from './state/TourContext'
import { InstallGameWrapper } from './screens/Library/components/InstallModal'
import StoreStatusWarning from './components/UI/StoreStatusWarning'
import { SettingsModalWrapper } from './screens/Settings/components/SettingsModal'
import AnalyticsDialog from './screens/Settings/components/AnalyticsDialog'
import ConsoleComboListener from './screens/ConsoleMode/components/ConsoleComboListener'
import AppErrorBoundary, {
  PageErrorBoundary
} from './components/UI/AppErrorBoundary'

function Root() {
  const {
    isRTL,
    isFullscreen,
    isFrameless,
    experimentalFeatures,
    help,
    disableAnimations
  } = useContext(ContextProvider)

  const hasNativeOverlayControls = navigator['windowControlsOverlay']?.visible
  const showOverlayControls = isFrameless && !hasNativeOverlayControls

  const isConsoleMode = useLocation().pathname.startsWith('/console')

  const theme = createTheme({
    direction: isRTL ? 'rtl' : 'ltr',
    typography: {
      fontFamily: 'var(--primary-font-family)'
    },
    components: {
      MuiPaper: {
        styleOverrides: {
          root: {
            color: 'var(--text-default)',
            backgroundColor: 'var(--background)'
          }
        }
      },
      MuiTooltip: {
        styleOverrides: {
          tooltip: {
            fontSize: 'var(--body-md)',
            backgroundColor: 'var(--background-darker)',
            color: 'var(--text-default)',
            padding: 'var(--space-md)',
            borderRadius: 'var(--radius-sm)',
            maxWidth: '350px'
          }
        }
      }
    }
  })

  return (
    <div
      id="app"
      // focus target used by the gamepad handler when nothing else is focused
      tabIndex={-1}
      className={classNames('App', {
        isRTL,
        frameless: isFrameless,
        fullscreen: isFullscreen,
        disableAnimations,
        consoleMode: isConsoleMode
      })}
      // disable dragging for all elements by default
      onDragStart={(e) => e.preventDefault()}
    >
      <ThemeProvider theme={theme}>
        {isConsoleMode ? (
          <main className="content consoleContent">
            {/* dialogs and the on-screen keyboard must be reachable from the
                console UI too, e.g. launch-option pickers and errors */}
            <DialogHandler />
            <InstallGameWrapper />
            <StoreStatusWarning />
            <SettingsModalWrapper />
            <ExternalLinkDialog />
            <LogFileUploadDialog />
            <UploadedLogFilesList />
            <Outlet />
            <AnalyticsDialog />
            <dialog className="simple-keyboard-wrapper">
              <div className="simple-keyboard"></div>
            </dialog>
          </main>
        ) : (
          <TourProvider>
            <ConsoleComboListener />
            <OfflineMessage />
            <Sidebar />
            <main className="content">
              <DialogHandler />
              <InstallGameWrapper />
              <StoreStatusWarning />
              <SettingsModalWrapper />
              <ExternalLinkDialog />
              <LogFileUploadDialog />
              <UploadedLogFilesList />
              <Outlet />
              <AnalyticsDialog />
            </main>
            <div className="controller">
              <ControllerHints />
              <dialog className="simple-keyboard-wrapper">
                <div className="simple-keyboard"></div>
              </dialog>
            </div>
            {showOverlayControls && <WindowControls />}
            {experimentalFeatures.enableHelp && <Help items={help.items} />}
          </TourProvider>
        )}
      </ThemeProvider>
    </div>
  )
}

function makeLazyFunc(
  importedFile: Promise<Record<'default', React.ComponentType>>
) {
  return async () => {
    const component = await importedFile
    return { Component: component.default }
  }
}

const router = createHashRouter([
  {
    path: '/',
    element: <Root />,
    // Lazy routes render nothing while loading
    HydrateFallback: () => null,
    errorElement: <AppErrorBoundary />,
    children: [
      {
        // Pathless layout route: keeps ShellError for shell failures while
        // page errors render inside main.content and leave the shell usable.
        errorElement: <PageErrorBoundary />,
        children: [
          {
            index: true,
            lazy: makeLazyFunc(import('./screens/Library'))
          },
          {
            path: 'login',
            lazy: makeLazyFunc(import('./screens/Login'))
          },
          {
            path: 'store/:store',
            lazy: makeLazyFunc(import('./screens/WebView'))
          },
          {
            path: 'wiki',
            lazy: makeLazyFunc(import('./screens/WebView'))
          },
          {
            path: 'gamepage/:runner/:appName',
            lazy: makeLazyFunc(import('./screens/Game/GamePage'))
          },
          {
            path: 'workshop/:appName',
            lazy: makeLazyFunc(import('./screens/Workshop'))
          },
          {
            path: 'workshop/:appName/item/:itemId',
            lazy: makeLazyFunc(import('./screens/Workshop/Item'))
          },
          {
            path: 'workshop/:appName/author/:profile',
            lazy: makeLazyFunc(import('./screens/Workshop/Author'))
          },
          {
            path: 'store-page',
            lazy: makeLazyFunc(import('./screens/WebView'))
          },
          {
            path: 'discounts',
            lazy: makeLazyFunc(import('./screens/Discounts'))
          },
          {
            path: 'loginweb/:runner',
            lazy: makeLazyFunc(import('./screens/WebView'))
          },
          {
            path: 'settings/:type',
            lazy: makeLazyFunc(import('./screens/Settings'))
          },
          {
            path: 'wine-manager',
            lazy: makeLazyFunc(import('./screens/WineManager'))
          },
          {
            path: 'download-manager',
            lazy: makeLazyFunc(import('./screens/DownloadManager'))
          },
          {
            path: 'accessibility',
            lazy: makeLazyFunc(import('./screens/Accessibility'))
          },
          {
            path: 'support',
            lazy: makeLazyFunc(import('./screens/Support'))
          },
          {
            path: 'console',
            lazy: makeLazyFunc(import('./screens/ConsoleMode'))
          },
          {
            path: '*',
            element: <Navigate replace to="/" />
          }
        ]
      }
    ]
  }
])

export default function App() {
  return <RouterProvider router={router} />
}
