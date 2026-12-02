import type { AntiCheatInfo } from 'common/types'
import { expect } from 'storybook/test'
import type { Meta, StoryObj } from '@storybook/react-vite'

import Anticheat from '.'

const base: AntiCheatInfo = {
  status: 'Supported',
  anticheats: ['Easy Anti-Cheat'],
  notes: [],
  native: false,
  storeIds: {},
  reference: 'https://areweanticheatyet.com/',
  updates: []
}

const meta = {
  title: 'Feedback/Anticheat',
  component: Anticheat,
  args: { anticheatInfo: base },
  parameters: {
    docs: {
      description: {
        component:
          'Anticheat compatibility notice shown on the game page, sourced from AreWeAntiCheatYet. It is an Alert with the variant picked from the status, so it reads the same as every other inline message. Passing null renders nothing.'
      }
    }
  }
} satisfies Meta<typeof Anticheat>

export default meta

type Story = StoryObj<typeof meta>

export const Supported: Story = {}

export const Running: Story = {
  args: { anticheatInfo: { ...base, status: 'Running' } }
}

export const Broken: Story = {
  args: {
    anticheatInfo: {
      ...base,
      status: 'Broken',
      anticheats: ['BattlEye', 'Easy Anti-Cheat']
    }
  }
}

export const Denied: Story = {
  args: { anticheatInfo: { ...base, status: 'Denied' } }
}

export const AnticheatRemoved: Story = {
  args: { anticheatInfo: { ...base, anticheats: [] } }
}

export const NothingWhenUnknown: Story = {
  args: { anticheatInfo: null },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('.anticheatInfo')).toBeNull()
  }
}

export const UsesTheAlertComponent: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('.Alert')).not.toBeNull()
  }
}

export const FortniteOnLinux: Story = {
  args: {
    anticheatInfo: { ...base, status: 'Denied' },
    appName: 'Fortnite',
    runner: 'legendary',
    platform: 'linux'
  },
  play: async ({ canvasElement }) => {
    const text = canvasElement.textContent ?? ''
    await expect(text).toContain('Fortnite on Linux (beta)')
    await expect(text).toContain('Fortnite runs in Heroic through Proton')
    await expect(text).toContain(
      'Steam Deck and SteamOS are not supported for Fortnite yet.'
    )
    await expect(text).toContain(
      'AreWeAntiCheatYet may still list Fortnite as unsupported.'
    )
    await expect(text).toContain("Read Epic's Linux setup guide")
    await expect(text).not.toContain('Denied')
    await expect(text).not.toContain('This game includes anticheat software')
  }
}

export const FortniteOnLinuxWithoutData: Story = {
  args: {
    anticheatInfo: null,
    appName: 'fortnite',
    runner: 'legendary',
    platform: 'linux'
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('.anticheatInfo')).not.toBeNull()
    await expect(canvasElement.textContent).toContain(
      'Fortnite on Linux (beta)'
    )
    await expect(canvasElement.textContent).toContain(
      'Steam Deck and SteamOS are not supported for Fortnite yet.'
    )
  }
}

export const FortniteOnWindowsKeepsGeneric: Story = {
  args: {
    anticheatInfo: { ...base, status: 'Denied' },
    appName: 'Fortnite',
    runner: 'legendary',
    platform: 'win32'
  },
  play: async ({ canvasElement }) => {
    const text = canvasElement.textContent ?? ''
    await expect(text).toContain('This game includes anticheat software')
    await expect(text).toContain('Denied')
    await expect(text).not.toContain('Fortnite on Linux (beta)')
  }
}
