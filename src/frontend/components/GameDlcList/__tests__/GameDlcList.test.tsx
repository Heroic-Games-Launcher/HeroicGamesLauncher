/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen } from '@testing-library/react'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { DLCInfo } from 'common/types/legendary'
import { DLCInfo as GOGDLCInfo } from 'common/types/gog'
import { GameInfo } from 'common/types'
import translation from '../../../../../public/locales/en/translation.json'
import GameDlcList from '..'

jest.mock('frontend/components/UI/SettingsCard/index.css', () => ({}))
jest.mock('frontend/components/UI/ToggleSwitch/index.css', () => ({}))
jest.mock('frontend/components/UI/SettingRow/index.css', () => ({}))
jest.mock('frontend/components/UI/InfoTooltip/index.css', () => ({}))
jest.mock('frontend/components/UI/Icon/index.css', () => ({}))
jest.mock('frontend/components/UI/Panel/index.css', () => ({}))
jest.mock('frontend/components/UI/DLCList/index.scss', () => ({}))
jest.mock('frontend/components/UI/CachedImage', () => () => null)
jest.mock('../LegendaryDlcList', () => () => null)
jest.mock('../GogDlcList', () => () => null)
jest.mock('../SteamDlcList', () => () => null)
jest.mock('frontend/helpers', () => ({
  size: (bytes: number) => `${bytes} B`,
  getGameInfo: jest.fn(async () => Promise.resolve(null)),
  getInstallInfo: jest.fn(async () => Promise.resolve(null))
}))

const gogCatalog = [
  {
    app_name: 'gog-1',
    title: 'GOG DLC',
    imageUrl: 'https://example.invalid/dlc.jpg',
    storeUrl: 'https://www.gog.com/game/dlc'
  }
]

beforeEach(() => {
  Object.defineProperty(window, 'api', {
    configurable: true,
    value: {
      logError: jest.fn()
    }
  })
})

const epicGame = { runner: 'legendary', app_name: 'epic' } as GameInfo
const gogGame = { runner: 'gog', app_name: 'gog' } as GameInfo

const dlcs = [
  { app_name: 'dlc-1', title: 'DLC One' },
  { app_name: 'dlc-2', title: 'DLC Two' }
] as DLCInfo[]

const gogDlcs = [
  {
    app_name: 'gog-1',
    title: 'GOG DLC',
    perLangSize: {
      '*': { download_size: 100, disk_size: 0 },
      'de-DE': { download_size: 20, disk_size: 0 }
    }
  }
] as GOGDLCInfo[]

const i18n = createInstance()

beforeAll(async () => {
  await i18n.init({
    lng: 'en',
    ns: ['translation'],
    defaultNS: 'translation',
    resources: { en: { translation } },
    interpolation: { escapeValue: false },
    react: { useSuspense: false }
  })
})

const renderPanel = (dlcsToInstall: string[], setDlcsToInstall = jest.fn()) =>
  render(
    <I18nextProvider i18n={i18n}>
      <GameDlcList
        gameInfo={epicGame}
        dlcs={dlcs}
        selection={{ selected: dlcsToInstall, onChange: setDlcsToInstall }}
      />
    </I18nextProvider>
  )

const masterCheckbox = () => {
  const element = screen.getByLabelText('Install all DLCs')
  if (!(element instanceof HTMLInputElement)) {
    throw new Error('Expected the master DLC checkbox')
  }
  return element
}

describe('DLC master toggle', () => {
  it('is off when nothing is selected', () => {
    renderPanel([])

    expect(masterCheckbox().checked).toBe(false)
    expect(masterCheckbox().indeterminate).toBe(false)
  })

  it('is mixed when part of the list is selected', () => {
    renderPanel(['dlc-1'])

    expect(masterCheckbox().checked).toBe(false)
    expect(masterCheckbox().indeterminate).toBe(true)
    expect(masterCheckbox().getAttribute('aria-checked')).toBe('mixed')
  })

  it('is on when every DLC is selected', () => {
    renderPanel(['dlc-1', 'dlc-2'])

    expect(masterCheckbox().checked).toBe(true)
    expect(masterCheckbox().indeterminate).toBe(false)
  })

  it('selects every DLC from none', () => {
    const setDlcsToInstall = jest.fn()
    renderPanel([], setDlcsToInstall)

    fireEvent.click(masterCheckbox())

    expect(setDlcsToInstall).toHaveBeenCalledWith(['dlc-1', 'dlc-2'])
  })

  it('clears the selection when everything is selected', () => {
    const setDlcsToInstall = jest.fn()
    renderPanel(['dlc-1', 'dlc-2'], setDlcsToInstall)

    fireEvent.click(masterCheckbox())

    expect(setDlcsToInstall).toHaveBeenCalledWith([])
  })

  it('selects everything from a partial selection', () => {
    const setDlcsToInstall = jest.fn()
    renderPanel(['dlc-1'], setDlcsToInstall)

    fireEvent.click(masterCheckbox())

    expect(setDlcsToInstall).toHaveBeenCalledWith(['dlc-1', 'dlc-2'])
  })
})

describe('DLC rows', () => {
  it('toggles a single DLC', () => {
    const setDlcsToInstall = jest.fn()
    renderPanel(['dlc-1'], setDlcsToInstall)

    fireEvent.click(screen.getByLabelText('DLC Two'))

    expect(setDlcsToInstall).toHaveBeenCalledWith(['dlc-1', 'dlc-2'])
  })

  it('shows the GOG size for the chosen language', async () => {
    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <GameDlcList
            gameInfo={gogGame}
            dlcs={gogDlcs}
            selection={{ selected: [], onChange: jest.fn() }}
            language="de-DE"
          />
        </MemoryRouter>
      </I18nextProvider>
    )

    expect(await screen.findByText('120 B')).toBeTruthy()
  })

  it('links GOG DLCs to their store page', async () => {
    const onStoreOpen = jest.fn()
    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <GameDlcList
            gameInfo={gogGame}
            dlcs={gogDlcs}
            catalog={gogCatalog}
            selection={{ selected: [], onChange: jest.fn() }}
            onClose={onStoreOpen}
          />
        </MemoryRouter>
      </I18nextProvider>
    )

    const link = await screen.findByRole('link')
    expect(link.getAttribute('href')).toContain(
      encodeURIComponent('https://www.gog.com/game/dlc')
    )
    fireEvent.click(link)
    expect(onStoreOpen).toHaveBeenCalled()
  })
})
