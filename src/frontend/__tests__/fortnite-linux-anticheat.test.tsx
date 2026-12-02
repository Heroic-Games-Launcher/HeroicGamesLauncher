/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen } from '@testing-library/react'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'

import Anticheat from 'frontend/components/UI/Anticheat'
import { getFortniteLinuxConfirmOptions } from 'frontend/components/UI/Anticheat/FortniteLinuxConfirm'
import { LINUX_SETUP_GUIDE } from 'frontend/components/UI/Anticheat/FortniteLinuxCopy'
import { createNewWindow } from 'frontend/helpers'
import {
  anticheatConfirmationFor,
  isFortniteOnLinux,
  runAnticheatConfirmation
} from 'frontend/helpers/anticheat'
import { AntiCheatInfo } from 'common/types'
import translation from '../../../public/locales/en/translation.json'

jest.mock('frontend/components/UI/Anticheat/index.scss', () => ({}))
jest.mock('frontend/components/UI/Alert/index.css', () => ({}))
jest.mock('frontend/components/UI/Icon/index.css', () => ({}))
jest.mock('frontend/components/UI/DetailList/index.css', () => ({}))
jest.mock('frontend/components/UI/Link/index.css', () => ({}))
jest.mock('frontend/helpers', () => ({ createNewWindow: jest.fn() }))

const CAVEAT = 'Steam Deck and SteamOS are not supported for Fortnite yet.'

const TRACKER_NOTE = 'AreWeAntiCheatYet may still list Fortnite as unsupported.'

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

const withI18n = (ui: React.ReactElement) =>
  render(<I18nextProvider i18n={i18n}>{ui}</I18nextProvider>)

const renderAnticheat = (
  anticheatInfo: AntiCheatInfo | null,
  overrides: {
    appName?: string
    runner?: 'legendary' | 'gog'
    platform?: NodeJS.Platform | 'unknown'
  } = {}
) =>
  withI18n(
    <Anticheat
      anticheatInfo={anticheatInfo}
      appName="Some Game"
      runner="legendary"
      platform="linux"
      {...overrides}
    />
  )

describe('Fortnite on Linux notice', () => {
  it.each(['Denied', 'Broken', 'Unknown', 'Supported'])(
    'shows the notice instead of the %s status',
    (status) => {
      const { container } = renderAnticheat(withStatus(status), {
        appName: 'Fortnite'
      })

      expect(screen.getByText('Fortnite on Linux (beta)')).toBeTruthy()
      expect(
        screen.getByText(/Fortnite runs in Heroic through Proton/)
      ).toBeTruthy()
      expect(screen.getByText(CAVEAT)).toBeTruthy()
      expect(screen.getByText(TRACKER_NOTE)).toBeTruthy()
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
    expect(screen.getByText(CAVEAT)).toBeTruthy()
  })

  it('matches the app name case-insensitively', () => {
    renderAnticheat(withStatus('Denied'), { appName: 'FORTNITE' })

    expect(screen.getByText('Fortnite on Linux (beta)')).toBeTruthy()
    expect(screen.queryByText('Denied')).toBeNull()
  })

  it('renders the caveat in its own block', () => {
    renderAnticheat(null, { appName: 'Fortnite' })

    const caveat = screen.getByText(CAVEAT)
    expect(caveat.tagName).toBe('SPAN')
    expect(caveat.className).toContain('fortniteLinuxCopy__caveat')
  })

  it('opens the Epic guide in a new window', () => {
    renderAnticheat(null, { appName: 'Fortnite' })

    const guide = screen.getByText("Read Epic's Linux setup guide")
    fireEvent.click(guide)

    expect(guide.closest('a')?.getAttribute('href')).toBe(LINUX_SETUP_GUIDE)
    expect(createNewWindow).toHaveBeenCalledWith(LINUX_SETUP_GUIDE)
  })
})

describe('Fortnite on Linux install confirmation', () => {
  const confirm = (handleInstall = jest.fn(), path?: string) =>
    getFortniteLinuxConfirmOptions(
      i18n.getFixedT(null, 'translation'),
      handleInstall,
      path
    )

  it('uses the canonical copy with the tracker note', () => {
    const options = confirm()

    expect(options.title).toBe('Fortnite on Linux (beta)')

    const { container } = withI18n(<>{options.message}</>)

    expect(
      screen.getByText(/Fortnite runs in Heroic through Proton/)
    ).toBeTruthy()
    expect(screen.getByText(CAVEAT)).toBeTruthy()
    expect(screen.getByText(TRACKER_NOTE)).toBeTruthy()
    expect(screen.getByText("Read Epic's Linux setup guide")).toBeTruthy()
    expect(container.textContent).not.toContain(
      'there is nothing you (or the Heroic team) can do about it'
    )
  })

  it('offers Continue installation and Cancel', () => {
    const options = confirm()

    expect(options.buttons.map((button) => button.text)).toEqual([
      'Continue installation',
      'Cancel'
    ])
  })

  it('continues the install with the anticheat check already accepted', () => {
    const handleInstall = jest.fn()
    const options = confirm(handleInstall, '/games/fortnite')

    options.buttons[0].onClick()

    expect(handleInstall).toHaveBeenCalledWith('/games/fortnite', true)
    expect(handleInstall).toHaveBeenCalledTimes(1)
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

  it.each(['Denied', 'Broken', 'Unknown', 'Supported'])(
    'asks for the Fortnite confirmation on Linux with %s',
    (status) => {
      expect(
        anticheatConfirmationFor(withStatus(status), 'linux', fortnite)
      ).toBe('fortnite')
    }
  )

  it('asks for the Fortnite confirmation without anticheat data', () => {
    expect(anticheatConfirmationFor(null, 'linux', fortnite)).toBe('fortnite')
  })

  it('keeps the generic confirmation for other games', () => {
    expect(
      anticheatConfirmationFor(withStatus('Denied'), 'linux', {
        appName: 'Apex Legends',
        runner: 'legendary'
      })
    ).toBe('generic')
  })

  it('keeps the generic confirmation for Fortnite on Windows', () => {
    expect(
      anticheatConfirmationFor(withStatus('Denied'), 'win32', fortnite)
    ).toBe('generic')
  })

  it('has no confirmation for supported anticheat on other games', () => {
    expect(
      anticheatConfirmationFor(withStatus('Supported'), 'linux', {
        appName: 'Apex Legends',
        runner: 'legendary'
      })
    ).toBeNull()
  })

  it('has no confirmation without anticheat data on other games', () => {
    expect(
      anticheatConfirmationFor(null, 'linux', {
        appName: 'Apex Legends',
        runner: 'legendary'
      })
    ).toBeNull()
  })

  it('does not ask again once the confirmation was accepted', () => {
    expect(
      anticheatConfirmationFor(withStatus('Denied'), 'linux', fortnite, true)
    ).toBeNull()
  })
})

describe('anticheat confirmation dispatch', () => {
  it('routes Fortnite to its own confirmation only', () => {
    const fortnite = jest.fn()
    const generic = jest.fn()

    expect(runAnticheatConfirmation('fortnite', { fortnite, generic })).toBe(
      true
    )
    expect(fortnite).toHaveBeenCalledTimes(1)
    expect(generic).not.toHaveBeenCalled()
  })

  it('routes other unsafe games to the generic confirmation only', () => {
    const fortnite = jest.fn()
    const generic = jest.fn()

    expect(runAnticheatConfirmation('generic', { fortnite, generic })).toBe(
      true
    )
    expect(generic).toHaveBeenCalledTimes(1)
    expect(fortnite).not.toHaveBeenCalled()
  })

  it('opens nothing when no confirmation is needed', () => {
    const fortnite = jest.fn()
    const generic = jest.fn()

    expect(runAnticheatConfirmation(null, { fortnite, generic })).toBe(false)
    expect(fortnite).not.toHaveBeenCalled()
    expect(generic).not.toHaveBeenCalled()
  })
})
