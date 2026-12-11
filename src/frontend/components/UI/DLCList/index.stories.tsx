import React, { useState } from 'react'
import { expect, fn } from 'storybook/test'
import type { Meta, StoryObj } from '@storybook/react-vite'

import DLCList, { DLCListItem } from '.'

const items: DLCListItem[] = [
  {
    id: 'phantom-liberty',
    title: 'Phantom Liberty',
    checked: true,
    size: 32_212_254_720
  },
  {
    id: 'rt-overdrive',
    title: 'Ray Tracing Overdrive pack',
    checked: false,
    size: 1_073_741_824
  }
]

const meta = {
  title: 'Data Display/DLCList',
  component: DLCList,
  args: {
    title: 'DLCs',
    items,
    onToggle: fn()
  },
  parameters: {
    docs: {
      description: {
        component:
          'The shared DLC list. Every store maps its DLCs to rows with a toggle, and optionally size, art and a store link.'
      }
    }
  }
} satisfies Meta<typeof DLCList>

export default meta

type Story = StoryObj<typeof meta>

export const WithSizes: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Phantom Liberty')).toBeInTheDocument()
    await expect(canvas.getByLabelText('Phantom Liberty')).toBeChecked()
  }
}

type DemoProps = React.ComponentProps<typeof DLCList>

const SelectAllDemo = (args: DemoProps) => {
  const [selected, setSelected] = useState<string[]>(['phantom-liberty'])
  return (
    <DLCList
      {...args}
      items={args.items.map((item) => ({
        ...item,
        checked: selected.includes(item.id)
      }))}
      onToggle={({ id }) =>
        setSelected((prev) =>
          prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
        )
      }
      onToggleAll={setSelected}
    />
  )
}

export const SelectAll: Story = {
  render: (args) => <SelectAllDemo {...args} />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByLabelText('Install all DLCs'))
    await expect(
      canvas.getByLabelText('Ray Tracing Overdrive pack')
    ).toBeChecked()
  }
}

export const WithArtAndStore: Story = {
  args: {
    items: [
      {
        id: '1',
        title: 'Owned expansion',
        checked: true,
        imageUrl: '',
        storeUrl: 'https://store.steampowered.com/app/1'
      },
      {
        id: '2',
        title: 'Soundtrack',
        checked: false,
        notOwned: true,
        imageUrl: 'https://example.invalid/header.jpg',
        storeUrl: 'https://store.steampowered.com/app/2'
      }
    ]
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText('Soundtrack')).toBeDisabled()
    await expect(canvas.getByText('Not owned')).toBeInTheDocument()
    await expect(canvas.getByText('Buy')).toBeInTheDocument()
    await expect(canvas.getByText('Open link')).toBeInTheDocument()
  }
}

export const Empty: Story = {
  args: { items: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('No DLCs found')).toBeInTheDocument()
  }
}
