/**
 * @jest-environment jsdom
 */
import { render, screen } from '@testing-library/react'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'

import MetadataStep from 'frontend/screens/Library/components/InstallModal/SideloadDialog/steps/MetadataStep'
import WikiLink from 'frontend/screens/Game/GamePage/components/WikiLink'
import AnticheatDisabledMessage from 'frontend/screens/Library/components/InstallModal/DownloadDialog/AnticheatDisabledMessage'
import enGamepage from '../../../public/locales/en/gamepage.json'
import esGamepage from '../../../public/locales/es/gamepage.json'

jest.mock('frontend/helpers', () => ({
  removeSpecialcharacters: (value: string) => value
}))

type Language = 'en' | 'es'

const catalogs = { en: enGamepage, es: esGamepage }

const LITERAL_ENTITIES = /&(nbsp|quot|amp|lt|gt);/

async function renderWithI18n(language: Language, ui: React.ReactElement) {
  const i18n = createInstance()
  await i18n.init({
    lng: language,
    fallbackLng: 'en',
    ns: ['gamepage'],
    defaultNS: 'gamepage',
    interpolation: { escapeValue: false },
    resources: { [language]: { gamepage: catalogs[language] } },
    react: { useSuspense: false }
  })

  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>{ui}</MemoryRouter>
    </I18nextProvider>
  )
}

describe('Trans renders the catalog for the active namespace', () => {
  it('translates the sideload import hint link', async () => {
    const { container } = await renderWithI18n(
      'es',
      <MetadataStep title="" setTitle={jest.fn()} platformSelection={null} />
    )

    expect(screen.queryByText('log into')).toBeNull()
    const link = screen.getByText('inicia sesión').closest('a')
    expect(link?.getAttribute('href')).toBe('/login')
    expect(container.textContent).not.toMatch(LITERAL_ENTITIES)
  })

  it('translates the known fixes link', async () => {
    const { container } = await renderWithI18n(
      'es',
      <WikiLink wikiLink="https://example.com/known-fixes" />
    )

    expect(screen.queryByText('Open page')).toBeNull()
    const link = screen.getByText('Abrir página').closest('a')
    expect(link?.getAttribute('href')).toBe('https://example.com/known-fixes')
    expect(container.textContent).not.toMatch(LITERAL_ENTITIES)
  })

  it('translates the anticheat disabled installation warning', async () => {
    const { container } = await renderWithI18n(
      'es',
      <AnticheatDisabledMessage />
    )

    expect(container.textContent).toContain('antitrampas')
    expect(container.textContent).not.toContain(
      'This game uses anticheat software'
    )
  })

  describe('HTML entities from the catalogs', () => {
    it('renders real quotes instead of the quot entity in Spanish', async () => {
      const { container } = await renderWithI18n(
        'es',
        <MetadataStep title="" setTitle={jest.fn()} platformSelection={null} />
      )

      expect(container.textContent).toContain('"Importar Juego"')
      expect(container.textContent).not.toMatch(LITERAL_ENTITIES)
    })

    it('renders real quotes instead of the quot entity in English', async () => {
      const { container } = await renderWithI18n(
        'en',
        <MetadataStep title="" setTitle={jest.fn()} platformSelection={null} />
      )

      expect(container.textContent).toContain('"Import Game"')
      expect(container.textContent).not.toMatch(LITERAL_ENTITIES)
    })

    it('renders the decoded space before the wiki link in both languages', async () => {
      const es = await renderWithI18n(
        'es',
        <WikiLink wikiLink="https://example.com/known-fixes" />
      )
      expect(es.container.textContent).toMatch(/leer esto:\sAbrir página/)
      expect(es.container.textContent).not.toMatch(LITERAL_ENTITIES)
      es.unmount()

      const en = await renderWithI18n(
        'en',
        <WikiLink wikiLink="https://example.com/known-fixes" />
      )
      expect(en.container.textContent).toMatch(/read this:\sOpen page/)
      expect(en.container.textContent).not.toMatch(LITERAL_ENTITIES)
    })
  })
})
