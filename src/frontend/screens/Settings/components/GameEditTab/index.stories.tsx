import { useContext, useMemo } from 'react'
import { expect, fn, userEvent } from 'storybook/test'
import type { Meta, StoryObj } from '@storybook/react-vite'

import type { GameInfo, WineInstallation } from 'common/types'
import type { ParsedProtonShorctut } from 'common/types/proton_shorctuts'
import type { SettingsContextType } from 'frontend/types'
import ContextProvider from 'frontend/state/ContextProvider'
import SettingsContext from '../../SettingsContext'
import GameEditTab from '.'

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

const storeGame: GameInfo = {
  app_name: 'gog-store-game',
  runner: 'gog',
  title: 'Hollow Knight',
  art_square: 'https://example.com/store-square.png',
  art_cover: 'https://example.com/store-cover.png',
  install: {
    executable: 'C:\\GOG\\Hollow Knight\\hollow_knight.exe',
    platform: 'Windows',
    install_path: 'C:\\GOG\\Hollow Knight'
  },
  is_installed: true,
  canRunOffline: true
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
      runner: gameInfo.runner,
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
          <GameEditTab
            onDirtyChange={onDirtyChange}
            onTitleSaved={onTitleSaved}
          />
        </div>
      </SettingsContext.Provider>
    </ContextProvider.Provider>
  )
}

const meta = {
  title: 'Overlays/GameEditTab',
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
          'Edits a sideloaded app or store game inside the Game settings Edit tab: details, launch configuration, artwork and explicit save/discard, with Reset to default for saved store metadata overrides.'
      }
    }
  }
} satisfies Meta<typeof EditorScene>

export default meta

type Story = StoryObj<typeof meta>

export const WindowsApp: Story = {
  play: async ({ canvas, canvasElement }) => {
    await expect(
      canvas.getByRole('heading', { name: 'Details' })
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
    await expect(
      canvasElement.querySelector('.sideloadImages img.heroImage')
    ).toBeInTheDocument()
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

export const StoreGameWithOverride: Story = {
  args: {
    gameInfo: {
      ...storeGame,
      overrides: {
        title: 'Hollow Knight (Modded)',
        art_square: 'https://example.com/custom-square.png',
        art_cover: 'https://example.com/custom-cover.png'
      }
    }
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('heading', { name: 'Details' })
    ).toBeInTheDocument()
    await expect(
      canvas.getByRole('heading', { name: 'Launch' })
    ).toBeInTheDocument()
    await expect(
      canvas.getByRole('heading', { name: 'Artwork' })
    ).toBeInTheDocument()
    await expect(
      canvas.getByRole('textbox', { name: 'Game/App Title' })
    ).toHaveValue('Hollow Knight (Modded)')
    await expect(
      canvas.getByRole('textbox', { name: 'Square art' })
    ).toHaveValue('https://example.com/custom-square.png')
    await expect(
      canvas.getByRole('textbox', { name: 'Cover/Hero art' })
    ).toHaveValue('https://example.com/custom-cover.png')
    await expect(
      canvas.getByRole('button', { name: 'Reset to default' })
    ).toBeEnabled()
    await expect(
      canvas.getByRole('textbox', { name: 'Executable override' })
    ).toHaveValue('')
    await expect(
      canvas.getByText(
        "Optional. Run this executable instead of the game's default one."
      )
    ).toBeInTheDocument()
    await expect(canvas.queryByText('Windows')).not.toBeInTheDocument()
    await expect(
      canvas.queryByRole('textbox', { name: 'Browser URL' })
    ).not.toBeInTheDocument()
    await expect(
      canvas.queryByText('Detected software')
    ).not.toBeInTheDocument()
  }
}

export const StoreGameWithExecutableOverride: Story = {
  args: {
    gameInfo: storeGame,
    targetExe: '/home/user/games/alt-hollow-knight.exe'
  },
  play: async ({ canvas }) => {
    const exe = canvas.getByRole('textbox', {
      name: 'Executable override'
    })
    await expect(exe).toHaveValue('/home/user/games/alt-hollow-knight.exe')
    await expect(exe).toHaveAttribute(
      'placeholder',
      "Use the game's default executable"
    )
    await expect(
      canvas.queryByRole('button', { name: 'Reset to default' })
    ).not.toBeInTheDocument()
    const title = canvas.getByRole('textbox', { name: 'Game/App Title' })
    await userEvent.type(title, ' Plus')
    await expect(canvas.getByText('Unsaved changes')).toBeInTheDocument()
    await expect(
      canvas.getByRole('button', { name: 'Save changes' })
    ).toBeEnabled()
  }
}

export const SteamGameNoLaunchCard: Story = {
  args: {
    gameInfo: {
      ...storeGame,
      app_name: 'steam-store-game',
      runner: 'steam',
      title: 'Steam game'
    }
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('heading', { name: 'Details' })
    ).toBeInTheDocument()
    await expect(
      canvas.getByRole('heading', { name: 'Artwork' })
    ).toBeInTheDocument()
    await expect(
      canvas.queryByRole('heading', { name: 'Launch' })
    ).not.toBeInTheDocument()
    await expect(
      canvas.queryByRole('textbox', { name: 'Executable override' })
    ).not.toBeInTheDocument()
    await expect(canvas.queryByText('Platform')).not.toBeInTheDocument()
  }
}

export const StoreGameNotInstalled: Story = {
  args: {
    gameInfo: {
      ...storeGame,
      app_name: 'gog-not-installed',
      is_installed: false,
      install: {}
    }
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('heading', { name: 'Details' })
    ).toBeInTheDocument()
    await expect(
      canvas.getByRole('heading', { name: 'Artwork' })
    ).toBeInTheDocument()
    await expect(
      canvas.queryByRole('heading', { name: 'Launch' })
    ).not.toBeInTheDocument()
    await expect(
      canvas.queryByRole('textbox', { name: 'Executable override' })
    ).not.toBeInTheDocument()
    await expect(canvas.queryByText('Windows')).not.toBeInTheDocument()
  }
}

export const ResetToDefaultDirty: Story = {
  args: {
    gameInfo: {
      ...storeGame,
      overrides: {
        title: 'Custom Hollow Knight',
        art_square: 'https://example.com/custom-square.png',
        art_cover: 'https://example.com/custom-cover.png'
      }
    },
    targetExe: '/home/user/games/alt.exe'
  },
  play: async ({ canvas }) => {
    const textbox = (name: string) => canvas.getByRole('textbox', { name })
    const reset = canvas.getByRole('button', { name: 'Reset to default' })

    await expect(textbox('Game/App Title')).toHaveValue('Custom Hollow Knight')
    await userEvent.click(reset)
    await expect(textbox('Game/App Title')).toHaveValue('Hollow Knight')
    await expect(textbox('Square art')).toHaveValue(
      'https://example.com/store-square.png'
    )
    await expect(textbox('Cover/Hero art')).toHaveValue(
      'https://example.com/store-cover.png'
    )
    await expect(textbox('Executable override')).toHaveValue(
      '/home/user/games/alt.exe'
    )
    await expect(canvas.getByText('Unsaved changes')).toBeInTheDocument()
    await expect(
      canvas.getByRole('button', { name: 'Save changes' })
    ).toBeEnabled()
    await expect(reset).toBeInTheDocument()

    await userEvent.click(
      canvas.getByRole('button', { name: 'Discard changes' })
    )
    await expect(textbox('Game/App Title')).toHaveValue('Custom Hollow Knight')
    await expect(textbox('Square art')).toHaveValue(
      'https://example.com/custom-square.png'
    )
    await expect(textbox('Cover/Hero art')).toHaveValue(
      'https://example.com/custom-cover.png'
    )
    await expect(
      canvas.getByRole('button', { name: 'Save changes' })
    ).toBeDisabled()
  }
}
