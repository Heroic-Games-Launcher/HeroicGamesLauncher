/**
 * @jest-environment jsdom
 */
import { render, screen } from '@testing-library/react'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { DlcCatalogEntry, GameInfo } from 'common/types'
import { DLCInfo } from 'common/types/gog'
import translation from '../../../../../public/locales/en/translation.json'
import gamepage from '../../../../../public/locales/en/gamepage.json'
import GogDlcList from '../GogDlcList'
import SelectDlcList from '../SelectDlcList'
import ContextProvider, { initialContext } from 'frontend/state/ContextProvider'

jest.mock('frontend/components/UI/SettingsCard/index.css', () => ({}))
jest.mock('frontend/components/UI/ToggleSwitch/index.css', () => ({}))
jest.mock('frontend/components/UI/SettingRow/index.css', () => ({}))
jest.mock('frontend/components/UI/InfoTooltip/index.css', () => ({}))
jest.mock('frontend/components/UI/Icon/index.css', () => ({}))
jest.mock('frontend/components/UI/DLCList/index.scss', () => ({}))
jest.mock('frontend/components/UI/CachedImage', () => () => null)
jest.mock('frontend/helpers', () => ({
  size: (bytes: number) => `${bytes} B`,
  getGameInfo: jest.fn(async () => Promise.resolve(null)),
  getInstallInfo: jest.fn(async () => Promise.resolve(null))
}))

beforeEach(() => {
  Object.defineProperty(window, 'api', {
    configurable: true,
    value: {
      logError: jest.fn()
    }
  })
})

const gameInfo = {
  runner: 'gog',
  app_name: 'gog',
  is_installed: true,
  install: { installedDLCs: ['owned'] }
} as unknown as GameInfo

const owned = [
  {
    app_name: 'owned',
    title: 'Owned DLC',
    perLangSize: { '*': { download_size: 10, disk_size: 0 } }
  }
] as DLCInfo[]

const catalog: DlcCatalogEntry[] = [
  { app_name: 'owned', title: 'Owned DLC', imageUrl: '' },
  {
    app_name: 'shop',
    title: 'Shop DLC',
    imageUrl: '',
    storeUrl: 'https://www.gog.com/game/shop_dlc'
  }
]

const i18n = createInstance()

beforeAll(async () => {
  await i18n.init({
    lng: 'en',
    ns: ['translation', 'gamepage'],
    defaultNS: 'translation',
    resources: { en: { translation, gamepage } },
    interpolation: { escapeValue: false },
    react: { useSuspense: false }
  })
})

describe('GOG DLC list', () => {
  it('lists unowned DLCs with a store link', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <GogDlcList
            title="DLCs"
            dlcs={owned}
            catalog={catalog}
            gameInfo={gameInfo}
          />
        </MemoryRouter>
      </I18nextProvider>
    )

    const ownedToggle = screen.getByLabelText('Owned DLC')
    expect((ownedToggle as HTMLInputElement).checked).toBe(true)
    expect((ownedToggle as HTMLInputElement).disabled).toBe(false)

    const shopToggle = screen.getByLabelText('Shop DLC')
    expect((shopToggle as HTMLInputElement).disabled).toBe(true)
    expect(screen.getByText('Not owned')).toBeTruthy()
    expect(screen.getAllByText('Owned DLC')).toHaveLength(1)

    const link = screen.getByRole('link')
    expect(link.getAttribute('href')).toContain(
      encodeURIComponent('https://www.gog.com/game/shop_dlc')
    )
  })

  it('keeps unowned DLCs out of select all', () => {
    const onChange = jest.fn()
    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <SelectDlcList
            title="DLCs"
            runner="gog"
            dlcs={owned}
            catalog={catalog}
            selection={{ selected: [], onChange }}
          />
        </MemoryRouter>
      </I18nextProvider>
    )

    expect(screen.getByText('Shop DLC')).toBeTruthy()
    expect(screen.getByLabelText('Shop DLC')).toHaveProperty('disabled', true)
    screen.getByLabelText('Install all DLCs').click()
    expect(onChange).toHaveBeenCalledWith(['owned'])
  })

  it.each([
    [false, 'https://af.gog.com/game/shop_dlc?as=1838482841'],
    [true, 'https://www.gog.com/game/shop_dlc']
  ])('affiliate disabled=%s links to %s', (disableGOGAffiliate, expected) => {
    render(
      <ContextProvider.Provider
        value={{ ...initialContext, disableGOGAffiliate }}
      >
        <I18nextProvider i18n={i18n}>
          <MemoryRouter>
            <GogDlcList
              title="DLCs"
              dlcs={owned}
              catalog={catalog}
              gameInfo={gameInfo}
            />
          </MemoryRouter>
        </I18nextProvider>
      </ContextProvider.Provider>
    )

    expect(screen.getByRole('link').getAttribute('href')).toBe(
      `/store-page?store-url=${encodeURIComponent(expected)}`
    )
  })
})
