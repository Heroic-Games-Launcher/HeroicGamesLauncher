import { expect, userEvent } from 'storybook/test'
import type { Meta, StoryObj } from '@storybook/react-vite'

import { AppErrorScreen } from '.'

const sampleError = new TypeError(
  "Cannot read properties of undefined (reading 'toUpperCase')"
)
sampleError.stack = [
  "TypeError: Cannot read properties of undefined (reading 'toUpperCase')",
  '    at Library/index.tsx:71:20',
  '    at Array.sort (<anonymous>)'
].join('\n')

const meta = {
  title: 'Feedback/AppErrorBoundary',
  component: AppErrorScreen,
  args: {
    variant: 'shell',
    error: sampleError,
    route: '/gamepage/legendary/TestGame',
    onReload: () => undefined
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Shared crash screen. The shell variant takes over the window; the page variant replaces only the page content and keeps the sidebar usable.'
      }
    }
  }
} satisfies Meta<typeof AppErrorScreen>

export default meta

type Story = StoryObj<typeof meta>

export const Shell: Story = {
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('heading', { name: /Something went wrong/i })
    ).toBeInTheDocument()
    await expect(
      canvas.getByRole('button', { name: /Reload Heroic/i })
    ).toBeInTheDocument()
    await expect(
      canvas.getByRole('button', { name: /Copy error report/i })
    ).toBeInTheDocument()
    await expect(
      canvas.queryByRole('button', { name: /Back to library/i })
    ).not.toBeInTheDocument()
  }
}

export const Page: Story = {
  args: {
    variant: 'page',
    onBackToLibrary: () => undefined,
    onRetry: () => undefined,
    onReload: undefined
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('heading', { name: /This page couldn't load/i })
    ).toBeInTheDocument()
    await expect(
      canvas.getByRole('button', { name: /Back to library/i })
    ).toBeInTheDocument()
    await expect(
      canvas.getByRole('button', { name: /Copy error report/i })
    ).toBeInTheDocument()
    await expect(
      canvas.queryByRole('button', { name: /Reload Heroic/i })
    ).not.toBeInTheDocument()

    const trigger = canvas.getByRole('button', { name: /More actions/i })
    await expect(trigger).toHaveAttribute('aria-haspopup', 'menu')
    await userEvent.click(trigger)
    await expect(
      await canvas.findByRole('menuitem', { name: /Try this page again/i })
    ).toBeInTheDocument()
    await expect(
      canvas.queryByRole('menuitem', { name: /Reload/i })
    ).not.toBeInTheDocument()
  }
}
