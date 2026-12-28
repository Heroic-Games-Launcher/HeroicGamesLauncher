import { useContext } from 'react'
import { expect, fn } from 'storybook/test'
import type { Meta, StoryObj } from '@storybook/react-vite'

import ContextProvider from 'frontend/state/ContextProvider'

import SteamLogin from '.'

const meta = {
  title: 'Overlays/SteamLogin',
  component: SteamLogin,
  args: { backdropClick: fn() },
  parameters: {
    docs: {
      story: { inline: false, height: '680px' },
      description: {
        component:
          'Steam sign-in with credentials and a QR code side by side, shown after a limitations notice.'
      }
    }
  }
} satisfies Meta<typeof SteamLogin>

export default meta

type Story = StoryObj<typeof meta>

export const Notice: Story = {}

export const FailedLogin: Story = {
  decorators: [
    (Story) => {
      const context = useContext(ContextProvider)
      const steam = {
        ...context.steam,
        login: async () =>
          Promise.resolve({ status: 'error' as const, error: 'failed' }),
        loginQr: async () =>
          Promise.resolve({ status: 'error' as const, error: 'expired' })
      }
      return (
        <ContextProvider.Provider value={{ ...context, steam }}>
          <Story />
        </ContextProvider.Provider>
      )
    }
  ],
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'I Agree' }))
    await userEvent.type(canvas.getByLabelText('Username'), 'user')
    await userEvent.type(canvas.getByLabelText('Password'), 'password')
    await userEvent.click(canvas.getByRole('button', { name: 'Log in' }))

    await canvas.findByText(/^Login failed/)
    await canvas.findByText(/^The QR code expired/)

    // The QR error must not widen its column at the expense of the credentials
    const width = (selector: string) =>
      canvasElement.querySelector(selector)!.getBoundingClientRect().width
    await expect(width('.steam-credentials')).toBeGreaterThanOrEqual(
      width('.steam-qr-column')
    )
  }
}
