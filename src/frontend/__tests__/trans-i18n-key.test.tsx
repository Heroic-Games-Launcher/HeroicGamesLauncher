/**
 * @jest-environment jsdom
 */
import { render, screen } from '@testing-library/react'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'

import MetadataStep from 'frontend/screens/Library/components/InstallModal/SideloadDialog/steps/MetadataStep'
import WikiLink from 'frontend/screens/Game/GamePage/components/WikiLink'
import esGamepage from '../../../public/locales/es/gamepage.json'

jest.mock('frontend/helpers', () => ({
  removeSpecialcharacters: (value: string) => value
}))

const i18n = createInstance()

beforeAll(async () => {
  await i18n.init({
    lng: 'es',
    fallbackLng: 'en',
    ns: ['gamepage'],
    defaultNS: 'gamepage',
    interpolation: { escapeValue: false },
    resources: { es: { gamepage: esGamepage } },
    react: { useSuspense: false }
  })
})

const renderWithI18n = (ui: React.ReactElement) =>
  render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>{ui}</MemoryRouter>
    </I18nextProvider>
  )

describe('Trans renders the catalog for the active namespace', () => {
  it('translates the sideload import hint link on MetadataStep', () => {
    renderWithI18n(
      <MetadataStep title="" setTitle={jest.fn()} platformSelection={null} />
    )

    expect(screen.queryByText('log into')).toBeNull()
    const link = screen.getByText('inicia sesión').closest('a')
    expect(link?.getAttribute('href')).toBe('/login')
  })

  it('translates the known fixes link on the game page', () => {
    renderWithI18n(<WikiLink wikiLink="https://example.com/known-fixes" />)

    expect(screen.queryByText('Open page')).toBeNull()
    const link = screen.getByText('Abrir página').closest('a')
    expect(link?.getAttribute('href')).toBe('https://example.com/known-fixes')
  })
})
