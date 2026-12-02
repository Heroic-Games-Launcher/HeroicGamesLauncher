/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen } from '@testing-library/react'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'

import Anticheat from 'frontend/components/UI/Anticheat'
import { createNewWindow } from 'frontend/helpers'
import {
  isFortniteOnLinux,
  needsAnticheatConfirmation
} from 'frontend/helpers/anticheat'
import { AntiCheatInfo } from 'common/types'
import translation from '../../../public/locales/en/translation.json'

jest.mock('frontend/components/UI/Anticheat/index.scss', () => ({}))
jest.mock('frontend/components/UI/Alert/index.css', () => ({}))
jest.mock('frontend/components/UI/Icon/index.css', () => ({}))
jest.mock('frontend/components/UI/DetailList/index.css', () => ({}))
jest.mock('frontend/helpers', () => ({ createNewWindow: jest.fn() }))

const LINUX_GUIDE = 'https://www.easy.ac/support/articles#linux-setup'

const base: AntiCheatInfo = {
  status: 'Denied',
  anticheats: ['Easy Anti-Cheat'],
  notes: [],
  native: false,
  storeIds: {
    epic: { namespace: 'fn', slug: 'fortnite' }
  },
  reference: 'https://areweanticheatyet.com/?search=fortnite',
  updates: []
}

const withStatus = (status: string) => ({ ...base, status }) as AntiCheatInfo

const i18n = createInstance()

beforeAll(async () => {
  await i18n.init({
    lng: 'en',
    ns: ['translation'],
    defaultNS: 'translation',
    interpolation: { escapeValue: false },
    resources: { en: { translation } },
    react: { useSuspense: false }
  })
})

const renderAnticheat = (
  anticheatInfo: AntiCheatInfo | null,
  overrides: {
    appName?: string
    runner?: 'legendary' | 'gog'
    platform?: NodeJS.Platform | 'unknown'
  } = {}
) =>
  render(
    <I18nextProvider i18n={i18n}>
      <Anticheat
        anticheatInfo={anticheatInfo}
        appName="Some Game"
        runner="legendary"
        platform="linux"
        {...overrides}
      />
    </I18nextProvider>
  )

describe('Fortnite on Linux notice', () => {
  it.each(['Denied', 'Broken', 'Unknown', 'Supported'])(
    'shows the notice instead of the %s status',
    (status) => {
      const { container } = renderAnticheat(withStatus(status), {
        appName: 'Fortnite'
      })

      expect(screen.getByText('Fortnite on Linux (beta)')).toBeTruthy()
      expect(screen.getByText(/Epic has enabled Easy Anti-Cheat/)).toBeTruthy()
      expect(
        screen.getByText(
          'AreWeAntiCheatYet may still list Fortnite as unsupported.'
        )
      ).toBeTruthy()
      expect(container.querySelector('.Alert--info')).not.toBeNull()
      expect(container.querySelector('.Alert--error')).toBeNull()

      // Nothing from the generic AWACY notice leaks into the Fortnite one.
      expect(screen.queryByText(status)).toBeNull()
      expect(screen.queryByText('Reference')).toBeNull()
      expect(screen.queryByText('Source')).toBeNull()
      expect(screen.queryByText(/Multiplayer features may not work/)).toBeNull()
      expect(
        screen.queryByText('This game includes anticheat software')
      ).toBeNull()
    }
  )

  it('shows the notice when AreWeAntiCheatYet has no data', () => {
    renderAnticheat(null, { appName: 'Fortnite' })

    expect(screen.getByText('Fortnite on Linux (beta)')).toBeTruthy()
  })

  it('matches the app name case-insensitively', () => {
    renderAnticheat(withStatus('Denied'), { appName: 'FORTNITE' })

    expect(screen.getByText('Fortnite on Linux (beta)')).toBeTruthy()
    expect(screen.queryByText('Denied')).toBeNull()
  })

  it('opens the Epic guide in a new window', () => {
    renderAnticheat(null, { appName: 'Fortnite' })

    fireEvent.click(screen.getByText("Read Epic's Linux setup guide"))

    expect(createNewWindow).toHaveBeenCalledWith(LINUX_GUIDE)
  })
})

describe('generic anticheat notice', () => {
  it('keeps the generic notice with the status for other games', () => {
    renderAnticheat(withStatus('Denied'))

    expect(
      screen.getByText('This game includes anticheat software')
    ).toBeTruthy()
    expect(screen.getByText(/Denied/)).toBeTruthy()
    expect(screen.getByText(/Multiplayer features may not work/)).toBeTruthy()
    expect(screen.queryByText('Fortnite on Linux (beta)')).toBeNull()
  })

  it('keeps the generic notice for Fortnite on Windows', () => {
    renderAnticheat(withStatus('Denied'), {
      appName: 'Fortnite',
      platform: 'win32'
    })

    expect(
      screen.getByText('This game includes anticheat software')
    ).toBeTruthy()
    expect(screen.getByText(/Denied/)).toBeTruthy()
    expect(screen.queryByText('Fortnite on Linux (beta)')).toBeNull()
  })
})

describe('anticheat gating', () => {
  const fortnite = { appName: 'Fortnite', runner: 'legendary' as const }

  it('only treats legendary Fortnite on Linux as the Fortnite case', () => {
    expect(isFortniteOnLinux('linux', fortnite)).toBe(true)
    expect(isFortniteOnLinux('linux', { ...fortnite, runner: 'gog' })).toBe(
      false
    )
    expect(isFortniteOnLinux('win32', fortnite)).toBe(false)
    expect(isFortniteOnLinux('darwin', fortnite)).toBe(false)
  })

  it.each(['Denied', 'Broken', 'Unknown'])(
    'skips the install confirmation for Fortnite on Linux with %s',
    (status) => {
      expect(
        needsAnticheatConfirmation(withStatus(status), 'linux', fortnite)
      ).toBe(false)
    }
  )

  it('skips the install confirmation when there is no anticheat data', () => {
    expect(needsAnticheatConfirmation(null, 'linux', fortnite)).toBe(false)
  })

  it('keeps the install confirmation for other games', () => {
    expect(
      needsAnticheatConfirmation(withStatus('Denied'), 'linux', {
        appName: 'Apex Legends',
        runner: 'legendary'
      })
    ).toBe(true)
  })

  it('keeps the install confirmation for Fortnite on Windows', () => {
    expect(
      needsAnticheatConfirmation(withStatus('Denied'), 'win32', fortnite)
    ).toBe(true)
  })

  it('does not confirm supported anticheat', () => {
    expect(
      needsAnticheatConfirmation(withStatus('Supported'), 'linux', {
        appName: 'Apex Legends',
        runner: 'legendary'
      })
    ).toBe(false)
  })
})
