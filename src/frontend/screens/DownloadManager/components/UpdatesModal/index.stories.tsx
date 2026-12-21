import { useContext, useEffect, useState } from 'react'
import type { DMQueueElement, GameInfo, GameStatus, Runner } from 'common/types'
import ContextProvider from 'frontend/state/ContextProvider'
import { expect, fn, screen, userEvent } from 'storybook/test'
import type { Meta, StoryObj } from '@storybook/react-vite'

import UpdatesModal from '.'

function game(
  appName: string,
  title: string,
  runner: Runner = 'legendary'
): GameInfo {
  return {
    runner,
    app_name: appName,
    title,
    art_cover: '',
    art_square: '',
    install: {},
    is_installed: true,
    canRunOffline: true
  }
}

function queueElement(
  appName: string,
  title: string,
  runner: Runner = 'legendary',
  extra: Partial<DMQueueElement> = {}
): DMQueueElement {
  const gameInfo = game(appName, title, runner)
  return {
    type: 'update',
    params: {
      appName,
      runner,
      gameInfo,
      path: '',
      platformToInstall: 'windows'
    },
    addToQueueTime: 0,
    startTime: 0,
    endTime: 0,
    ...extra
  }
}

const library = [
  game('hollow', 'Hollow Knight'),
  game('celeste', 'Celeste', 'gog'),
  game('hades', 'Hades', 'steam'),
  game('bastion', 'Bastion', 'gog'),
  game('transistor', 'Transistor', 'steam'),
  game('pyre', 'Pyre')
]

const longLibrary = Array.from({ length: 24 }, (_, index) =>
  game(
    `game-${index + 1}`,
    `Game ${String(index + 1).padStart(2, '0')}`,
    index % 2 === 0 ? 'legendary' : 'steam'
  )
)

function WithUpdates({
  contextLibrary = library,
  updates,
  libraryStatus = [],
  children
}: {
  contextLibrary?: GameInfo[]
  updates: string[]
  libraryStatus?: GameStatus[]
  children: React.ReactNode
}) {
  const appContext = useContext(ContextProvider)
  return (
    <ContextProvider.Provider
      value={{
        ...appContext,
        epic: { ...appContext.epic, library: contextLibrary },
        gameUpdates: updates,
        libraryStatus
      }}
    >
      {children}
    </ContextProvider.Provider>
  )
}

function FailedDemo({ onClose }: { onClose: () => void }) {
  const [finished, setFinished] = useState<DMQueueElement[]>([])
  const [updates, setUpdates] = useState(['hollow', 'celeste'])

  useEffect(() => {
    const original = window.api.updateGame
    window.api.updateGame = async (args) => {
      await original(args)
      const target = library.find(
        (item) => item.app_name === args.appName
      ) as GameInfo
      window.setTimeout(() => {
        setUpdates((current) => current.filter((name) => name !== args.appName))
        setFinished((current) => [
          ...current,
          queueElement(args.appName, target.title, args.runner, {
            status: 'error',
            endTime: Date.now() + 1
          })
        ])
      }, 50)
    }
    return () => {
      window.api.updateGame = original
    }
  }, [])

  return (
    <WithUpdates updates={updates}>
      <UpdatesModal
        queueElements={[]}
        queueState="idle"
        finished={finished}
        onClose={onClose}
      />
    </WithUpdates>
  )
}

const meta = {
  title: 'Overlays/UpdatesModal',
  component: UpdatesModal,
  args: {
    queueElements: [],
    queueState: 'running',
    finished: [],
    onClose: fn()
  },
  parameters: {
    docs: {
      story: { inline: false, height: '560px' },
      description: {
        component:
          'Lists games with updates as Available, Queued, Updating, Paused or Failed and lets the user update one or all.'
      }
    }
  }
} satisfies Meta<typeof UpdatesModal>

export default meta

type Story = StoryObj<typeof meta>

export const Available: Story = {
  render: (args) => (
    <WithUpdates updates={['hollow', 'celeste', 'hades']}>
      <UpdatesModal {...args} />
    </WithUpdates>
  )
}

export const MixedStates: Story = {
  render: (args) => {
    const queue = [
      queueElement('hollow', 'Hollow Knight'),
      queueElement('bastion', 'Bastion', 'gog', { pausedAt: 10 })
    ]
    return (
      <WithUpdates
        updates={['hollow', 'celeste', 'hades', 'bastion', 'transistor']}
      >
        <UpdatesModal {...args} queueElements={queue} queueState="running" />
      </WithUpdates>
    )
  }
}

export const PausedCurrent: Story = {
  render: (args) => {
    const queue = [queueElement('hollow', 'Hollow Knight')]
    return (
      <WithUpdates updates={['hollow', 'celeste']}>
        <UpdatesModal {...args} queueElements={queue} queueState="paused" />
      </WithUpdates>
    )
  }
}

export const LongList: Story = {
  render: (args) => {
    const updates = longLibrary.map((item) => item.app_name)
    return (
      <WithUpdates contextLibrary={longLibrary} updates={updates}>
        <UpdatesModal {...args} />
      </WithUpdates>
    )
  }
}

export const FailedRow: Story = {
  render: () => <FailedDemo onClose={fn()} />,
  play: async () => {
    await userEvent.click(
      await screen.findByRole('button', { name: 'Update Celeste' })
    )
    await expect(await screen.findByText('Failed')).toBeInTheDocument()
  }
}

function withSize(element: DMQueueElement, sizeBytes: number): DMQueueElement {
  return { ...element, params: { ...element.params, sizeBytes } }
}

export const KnownSizes: Story = {
  render: (args) => {
    const queue = [
      withSize(queueElement('hollow', 'Hollow Knight'), 1.2 * 1024 ** 3),
      withSize(
        queueElement('bastion', 'Bastion', 'gog', { pausedAt: 10 }),
        2 * 1024 ** 3
      )
    ]
    return (
      <WithUpdates
        updates={['hollow', 'celeste', 'hades', 'bastion', 'transistor']}
      >
        <UpdatesModal {...args} queueElements={queue} queueState="running" />
      </WithUpdates>
    )
  },
  play: async () => {
    await screen.findByRole('button', {
      name: 'Estimate Size for Celeste'
    })
    await expect(
      Array.from(document.querySelectorAll('.UpdateRow__store')).map(
        (el) => el.textContent
      )
    ).toContain('Download size 1.2\u00A0GiB · Epic Games')
    await expect(
      await screen.findByRole('button', {
        name: 'Estimate Size for Transistor'
      })
    ).toBeInTheDocument()
  }
}

function CheckingSizeDemo({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const original = window.api.getInstallInfo
    window.api.getInstallInfo = () => new Promise(() => undefined)
    return () => {
      window.api.getInstallInfo = original
    }
  }, [])
  return (
    <WithUpdates updates={['hollow', 'celeste']}>
      <UpdatesModal
        queueElements={[]}
        queueState="idle"
        finished={[]}
        onClose={onClose}
      />
    </WithUpdates>
  )
}

export const CheckingSize: Story = {
  render: () => <CheckingSizeDemo onClose={fn()} />,
  play: async () => {
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Estimate Size for Celeste'
      })
    )
    const button = await screen.findByRole('button', {
      name: 'Checking download size for Celeste'
    })
    await expect(button).toHaveTextContent('Checking…')
    await expect(button).toHaveAttribute('aria-disabled', 'true')
    await expect(button).toHaveAttribute('aria-busy', 'true')
  }
}

function FailedSizedDemo({ onClose }: { onClose: () => void }) {
  const [finished, setFinished] = useState<DMQueueElement[]>([])
  const [updates, setUpdates] = useState(['hollow', 'celeste'])
  const [queue, setQueue] = useState<DMQueueElement[]>([])

  useEffect(() => {
    const original = window.api.updateGame
    window.api.updateGame = async (args) => {
      await original(args)
      const target = library.find(
        (item) => item.app_name === args.appName
      ) as GameInfo
      const sized = withSize(
        queueElement(args.appName, target.title, args.runner),
        3 * 1024 ** 3
      )
      setQueue([sized])
      window.setTimeout(() => {
        setQueue([])
        setUpdates((current) => current.filter((name) => name !== args.appName))
        setFinished((current) => [
          ...current,
          queueElement(args.appName, target.title, args.runner, {
            status: 'error',
            endTime: Date.now() + 1
          })
        ])
      }, 150)
    }
    return () => {
      window.api.updateGame = original
    }
  }, [])

  return (
    <WithUpdates updates={updates}>
      <UpdatesModal
        queueElements={queue}
        queueState="running"
        finished={finished}
        onClose={onClose}
      />
    </WithUpdates>
  )
}

export const FailedKeepsCachedSize: Story = {
  render: () => <FailedSizedDemo onClose={fn()} />,
  play: async () => {
    await userEvent.click(
      await screen.findByRole('button', { name: 'Update Celeste' })
    )
    await expect(await screen.findByText('Failed')).toBeInTheDocument()
    await expect(document.querySelector('.UpdateRow__store')?.textContent).toBe(
      'Download size 3\u00A0GiB · GOG'
    )
    await expect(
      screen.queryByRole('button', { name: 'Estimate Size for Celeste' })
    ).toBeNull()
  }
}

export const LongStoreName: Story = {
  render: (args) => {
    const longGame = game('long', 'Game With A Long Store Name')
    return (
      <WithUpdates contextLibrary={[longGame]} updates={['long']}>
        <UpdatesModal {...args} />
      </WithUpdates>
    )
  },
  play: async () => {
    await expect(
      await screen.findByRole('button', {
        name: 'Estimate Size for Game With A Long Store Name'
      })
    ).toBeInTheDocument()
  }
}

export const NarrowLongStoreName: Story = {
  render: (args) => {
    const humble = game('humble', 'Humble Store Game', 'humble-bundle')
    const sized = game('sized', 'Sized Humble Game', 'humble-bundle')
    const sizedQueue = withSize(
      queueElement('sized', 'Sized Humble Game', 'humble-bundle'),
      1.2 * 1024 ** 3
    )
    return (
      <WithUpdates
        contextLibrary={[humble, sized]}
        updates={['humble', 'sized']}
      >
        <UpdatesModal
          {...args}
          queueElements={[sizedQueue]}
          queueState="running"
        />
      </WithUpdates>
    )
  },
  play: async () => {
    await document.fonts.ready
    const button = await screen.findByRole('button', {
      name: 'Estimate Size for Humble Store Game'
    })
    const dialog = button.closest('.MuiDialog-paper') as HTMLElement
    const metas = Array.from(
      dialog.querySelectorAll<HTMLElement>('.UpdateRow__store')
    )
    const actionMeta = metas.find((meta) =>
      meta.textContent?.includes('Estimate Size')
    ) as HTMLElement
    const sizedMeta = metas.find((meta) =>
      meta.textContent?.includes('Download size')
    ) as HTMLElement

    const checkViewport = async (
      viewportWidth: number,
      viewportHeight: number,
      expectsTruncation: boolean
    ) => {
      const paperWidth = Math.round(viewportWidth * 0.85)
      const paperHeight = viewportHeight - 64
      dialog.style.width = `${paperWidth}px`
      dialog.style.maxWidth = `${paperWidth}px`
      dialog.style.height = `${paperHeight}px`
      dialog.style.maxHeight = `${paperHeight}px`
      await new Promise((resolve) =>
        requestAnimationFrame(() => resolve(undefined))
      )
      const metaRect = actionMeta.getBoundingClientRect()
      const range = document.createRange()
      range.selectNodeContents(button)
      const labelRects = Array.from(range.getClientRects())
      await expect(labelRects.length).toBeGreaterThan(0)
      for (const rect of labelRects) {
        await expect(rect.left).toBeGreaterThanOrEqual(metaRect.left - 0.5)
        await expect(rect.right).toBeLessThanOrEqual(metaRect.right + 0.5)
      }
      await expect(actionMeta.textContent).toBe('Estimate Size · Humble Bundle')
      for (const meta of [actionMeta, sizedMeta]) {
        const metaStyle = getComputedStyle(meta)
        await expect(metaStyle.whiteSpace).toBe('nowrap')
        await expect(metaStyle.overflow).toBe('hidden')
        await expect(metaStyle.textOverflow).toBe('ellipsis')
      }
      await expect(sizedMeta.textContent).toMatch(
        /^Download size .+ · Humble Bundle$/
      )
      if (expectsTruncation) {
        await expect(sizedMeta.scrollWidth).toBeGreaterThan(
          sizedMeta.clientWidth
        )
      } else {
        await expect(actionMeta.scrollWidth).toBeLessThanOrEqual(
          actionMeta.clientWidth
        )
        await expect(sizedMeta.scrollWidth).toBeLessThanOrEqual(
          sizedMeta.clientWidth
        )
      }
    }

    await checkViewport(380, 320, true)
    await checkViewport(500, 350, false)
  }
}
