import { expect, fn, userEvent } from 'storybook/test'
import type { Meta, StoryObj } from '@storybook/react-vite'

import PresetPicker from '.'

const meta = {
  title: 'Overlays/PresetPicker',
  component: PresetPicker,
  args: {
    platform: 'linux',
    onSelectPreset: fn(),
    onCustom: fn()
  },
  render: (args) => (
    <div style={{ width: 860, maxWidth: '95vw' }}>
      <PresetPicker {...args} />
    </div>
  ),
  parameters: {
    docs: {
      story: { inline: false, height: '760px' },
      description: {
        component:
          'First screen of the Add Game dialog. Presets download official vendor installers (launchers) or open a curated web app, and the Custom card falls back to the manual sideload flow.'
      }
    }
  }
} satisfies Meta<typeof PresetPicker>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const PicksBattleNet: Story = {
  play: async ({ canvas, args }) => {
    await userEvent.click(canvas.getByTestId('preset-battlenet'))
    await expect(args.onSelectPreset).toHaveBeenCalled()
  }
}

export const PicksCustom: Story = {
  play: async ({ canvas, args }) => {
    await userEvent.click(canvas.getByTestId('preset-custom'))
    await expect(args.onCustom).toHaveBeenCalled()
  }
}
