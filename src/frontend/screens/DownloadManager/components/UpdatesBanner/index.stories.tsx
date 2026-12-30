import { useContext } from 'react'
import type { GameInfo } from 'common/types'
import ContextProvider from 'frontend/state/ContextProvider'
import { expect, fn } from 'storybook/test'
import type { Meta, StoryObj } from '@storybook/react-vite'

import UpdatesBanner from '.'

function game(appName: string, title: string): GameInfo {
  return {
    runner: 'legendary',
    app_name: appName,
    title,
    art_cover: '',
    art_square: '',
    install: {},
    is_installed: true,
    canRunOffline: true
  }
}

const library = [
  game('hollow', 'Hollow Knight'),
  game('celeste', 'Celeste'),
  game('hades', 'Hades')
]

function WithUpdates({
  updates,
  children,
  width
}: {
  updates: string[]
  children: React.ReactNode
  width?: number
}) {
  const appContext = useContext(ContextProvider)
  return (
    <ContextProvider.Provider
      value={{
        ...appContext,
        epic: { ...appContext.epic, library },
        gameUpdates: updates
      }}
    >
      <div
        style={{
          width: width ?? '100%',
          containerType: width ? 'inline-size' : undefined,
          containerName: width ? 'main-content' : undefined
        }}
      >
        {children}
      </div>
    </ContextProvider.Provider>
  )
}

const meta = {
  title: 'Patterns/DownloadManager/UpdatesBanner',
  component: UpdatesBanner,
  args: {
    queueElements: [],
    onViewUpdates: fn()
  },
  parameters: {
    docs: {
      description: {
        component:
          'Entry point on the Downloads screen when at least one installed game has an update.'
      }
    }
  }
} satisfies Meta<typeof UpdatesBanner>

export default meta

type Story = StoryObj<typeof meta>

export const Plural: Story = {
  render: (args) => (
    <WithUpdates updates={['hollow', 'celeste']}>
      <UpdatesBanner {...args} />
    </WithUpdates>
  ),
  play: async ({ canvas }) => {
    await expect(
      canvas.getByText('2 game updates available')
    ).toBeInTheDocument()
  }
}

export const Singular: Story = {
  render: (args) => (
    <WithUpdates updates={['hollow']}>
      <UpdatesBanner {...args} />
    </WithUpdates>
  )
}

export const Narrow: Story = {
  render: (args) => (
    <WithUpdates updates={['hollow', 'celeste']} width={560}>
      <UpdatesBanner {...args} />
    </WithUpdates>
  )
}

export const HiddenWithNoUpdates: Story = {
  render: (args) => (
    <WithUpdates updates={[]}>
      <UpdatesBanner {...args} />
    </WithUpdates>
  ),
  play: async () => {
    await expect(
      document.querySelector('.DownloadManager__updatesBanner')
    ).toBeNull()
  }
}
