import { useContext, useMemo } from 'react'
import { expect, fn, userEvent } from 'storybook/test'
import type { Meta, StoryObj } from '@storybook/react-vite'

import type { GameInfo, WineInstallation } from 'common/types'
import type { ParsedProtonShorctut } from 'common/types/proton_shorctuts'
import type { SettingsContextType } from 'frontend/types'
import ContextProvider from 'frontend/state/ContextProvider'
import SettingsContext from '../../SettingsContext'
import SideloadAppEditor from '.'

type SceneArgs = {
  gameInfo: GameInfo
  platform?: NodeJS.Platform
  wineVersion?: WineInstallation
  winePrefix?: string
  hasSgdbKey?: boolean
  shortcuts?: ParsedProtonShorctut[]
  targetExe?: string
  onDirtyChange?: (dirty: boolean) => void
  onTitleSaved?: (title: string) => void
}

const proton = {
  bin: '/usr/bin/proton',
  name: 'GE-Proton',
  type: 'proton'
} satisfies WineInstallation

const shortcuts: ParsedProtonShorctut[] = [
  {
    name: 'Battle.net',
    executable:
      '/home/user/Games/Heroic/Prefixes/default/Battle.net/drive_c/Program Files (x86)/Battle.net/Battle.net.exe'
  },
  {
    name: 'Hearthstone',
    executable:
      '/home/user/Games/Heroic/Prefixes/default/Battle.net/drive_c/Program Files (x86)/Hearthstone/Hearthstone.exe'
  }
]

const windowsGame: GameInfo = {
  app_name: 'sideload-windows',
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
  canRunOffline: true
}

const browserGame: GameInfo = {
  app_name: 'sideload-browser',
  runner: 'sideload',
  title: 'My web app',
  art_square: 'https://example.com/square.png',
  art_cover: 'https://example.com/hero.png',
  install: {
    executable: '',
    platform: 'Browser'
  },
  browserUrl: 'https://example.com',
  customUserAgent: '',
  launchFullScreen: false,
  is_installed: true,
  canRunOffline: false
}

function EditorScene({
  gameInfo,
  platform = 'win32',
  wineVersion = proton,
  winePrefix = '/home/user/Games/Heroic/Prefixes/default',
  hasSgdbKey = false,
  shortcuts: detectedShortcuts = [],
  targetExe = '',
  onDirtyChange,
  onTitleSaved
}: SceneArgs) {
  window.platform = platform
  window.api.getProtonShortcuts = () => Promise.resolve(detectedShortcuts)
  window.api.steamgriddb.hasApiKey = () => Promise.resolve(hasSgdbKey)

  const appContext = useContext(ContextProvider)
  const settingsContext = useMemo<SettingsContextType>(() => {
    const getSetting = ((
      key: keyof typeof gameInfo,
      fallback: unknown
    ): unknown => {
      if (key === ('wineVersion' as never)) {
        return wineVersion ?? fallback
      }
      if (key === ('winePrefix' as never)) {
        return winePrefix || fallback
      }
      if (key === ('targetExe' as never)) {
        return targetExe || fallback
      }
      return fallback
    }) as SettingsContextType['getSetting']

    return {
      getSetting,
      setSetting: fn(),
      config: {},
      isDefault: false,
      appName: gameInfo.app_name,
      runner: 'sideload',
      gameInfo,
      isMacNative: false,
      isLinuxNative: gameInfo.install.platform === 'linux'
    }
  }, [gameInfo, wineVersion, winePrefix, targetExe])

  return (
    <ContextProvider.Provider
      value={{
        ...appContext,
        refreshLibrary: () => Promise.resolve(undefined)
      }}
    >
      <SettingsContext.Provider value={settingsContext}>
        <div
          className="settingsDialogContent"
          style={{ width: 760, maxWidth: '95vw', padding: 16 }}
        >
          <SideloadAppEditor
            onDirtyChange={onDirtyChange}
            onTitleSaved={onTitleSaved}
          />
        </div>
      </SettingsContext.Provider>
    </ContextProvider.Provider>
  )
}

const meta = {
  title: 'Overlays/SideloadAppEditor',
  component: EditorScene,
  args: {
    gameInfo: windowsGame,
    onDirtyChange: fn(),
    onTitleSaved: fn()
  },
  parameters: {
    docs: {
      description: {
        component:
          'Edits a sideloaded app inside the Game settings App tab: details, launch configuration, artwork and explicit save/discard.'
      }
    }
  }
} satisfies Meta<typeof EditorScene>

export default meta

type Story = StoryObj<typeof meta>

export const WindowsApp: Story = {
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('heading', { name: 'App details' })
    ).toBeInTheDocument()
    await expect(
      canvas.getByRole('heading', { name: 'Launch' })
    ).toBeInTheDocument()
    await expect(
      canvas.getByRole('heading', { name: 'Artwork' })
    ).toBeInTheDocument()
    await expect(
      canvas.queryByText(/Are you adding a game/i)
    ).not.toBeInTheDocument()
    await expect(
      canvas.getByRole('textbox', { name: 'Game/App Title' })
    ).toHaveValue('Sideloaded game')
    await expect(
      canvas.getByRole('textbox', { name: 'Executable' })
    ).toHaveValue('C:\\Games\\game.exe')
    await expect(canvas.getByText('Windows')).toBeInTheDocument()
    await expect(
      canvas.getByRole('button', { name: 'Save changes' })
    ).toBeDisabled()
    await expect(
      canvas.getByRole('button', { name: 'Discard changes' })
    ).toBeDisabled()
  }
}

export const LinuxAppWithDetectedSoftware: Story = {
  args: {
    gameInfo: {
      ...windowsGame,
      app_name: 'sideload-linux',
      install: { executable: '', platform: 'Windows' }
    },
    platform: 'linux',
    wineVersion: proton,
    shortcuts
  },
  play: async ({ canvas }) => {
    const tile = await canvas.findByRole('button', { name: /Hearthstone/ })
    await userEvent.click(tile)
    await expect(
      canvas.getByRole('textbox', { name: 'Executable' })
    ).toHaveValue(shortcuts[1].executable)
    await expect(
      canvas.getByRole('button', { name: 'Save changes' })
    ).toBeEnabled()
  }
}

export const BrowserApp: Story = {
  args: {
    gameInfo: browserGame
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.queryByRole('textbox', { name: 'Executable' })
    ).not.toBeInTheDocument()
    await expect(
      canvas.getByRole('textbox', { name: 'Browser URL' })
    ).toHaveValue('https://example.com')
    await expect(
      canvas.getByRole('textbox', { name: 'Custom User Agent' })
    ).toBeInTheDocument()
    await expect(
      canvas.getByRole('checkbox', {
        name: 'Launch Fullscreen (F11 to exit)'
      })
    ).toBeInTheDocument()
    await expect(canvas.getByText('Browser')).toBeInTheDocument()
  }
}

export const NoArtworkFallback: Story = {
  args: {
    gameInfo: { ...windowsGame, art_square: '', art_cover: '' }
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(
      canvas.getByRole('textbox', { name: 'Square art' })
    ).toHaveValue('')
    const previews = canvasElement.querySelectorAll<HTMLImageElement>(
      '.sideloadImages img'
    )
    await expect(previews.length).toBe(2)
    for (const image of Array.from(previews)) {
      await expect(image.getAttribute('src')).toBeTruthy()
    }
  }
}

export const WithoutSgdbKey: Story = {
  args: {
    hasSgdbKey: false
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByText(/To search SteamGridDB for cover art/)
    ).toBeInTheDocument()
    await expect(
      canvas.getByRole('button', { name: /Settings → Advanced/ })
    ).toBeEnabled()
    await expect(
      canvas.queryByRole('button', { name: 'Square art' })
    ).not.toBeInTheDocument()
    await expect(
      canvas.queryByRole('button', { name: 'Cover/Hero art' })
    ).not.toBeInTheDocument()
  }
}

export const Dirty: Story = {
  play: async ({ canvas }) => {
    const title = canvas.getByRole('textbox', { name: 'Game/App Title' })
    await userEvent.type(title, ' Plus')
    await expect(canvas.getByText('Unsaved changes')).toBeInTheDocument()
    const save = canvas.getByRole('button', { name: 'Save changes' })
    const discard = canvas.getByRole('button', { name: 'Discard changes' })
    await expect(save).toBeEnabled()
    await expect(discard).toBeEnabled()
    await userEvent.click(discard)
    await expect(title).toHaveValue('Sideloaded game')
    await expect(save).toBeDisabled()
    await expect(discard).toBeDisabled()
  }
}

export const InvalidTitle: Story = {
  play: async ({ canvas }) => {
    const title = canvas.getByRole('textbox', { name: 'Game/App Title' })
    await userEvent.clear(title)
    await expect(canvas.getByRole('alert')).toHaveTextContent('Enter a title')
    await expect(title).toHaveAttribute('aria-invalid', 'true')
    await expect(
      canvas.getByRole('button', { name: 'Save changes' })
    ).toBeDisabled()
  }
}
