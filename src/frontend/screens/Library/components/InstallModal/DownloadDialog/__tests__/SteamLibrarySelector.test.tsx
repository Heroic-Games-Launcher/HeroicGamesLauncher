/**
 * @jest-environment jsdom
 */
import { render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import type { SteamInstallLibrary } from 'common/types/steam'
import gamepage from '../../../../../../../../public/locales/en/gamepage.json'
import SteamLibrarySelector from '../SteamLibrarySelector'

jest.mock('frontend/helpers', () => ({ size: () => '1 GB' }))

const i18n = createInstance()

beforeAll(async () => {
  await i18n.init({
    lng: 'en',
    ns: ['gamepage'],
    defaultNS: 'gamepage',
    resources: { en: { gamepage } },
    interpolation: { escapeValue: false },
    react: { useSuspense: false }
  })
})

const renderSelector = (
  libraries: SteamInstallLibrary[],
  props: Partial<ComponentProps<typeof SteamLibrarySelector>> = {}
) =>
  render(
    <I18nextProvider i18n={i18n}>
      <SteamLibrarySelector
        libraries={libraries}
        selectedPath=""
        onChange={jest.fn()}
        {...props}
      />
    </I18nextProvider>
  )

describe('SteamLibrarySelector empty states', () => {
  it('shows the no-library warning outside the select', () => {
    renderSelector([])

    expect(
      screen.getByText(
        'No Steam library folders found — add a drive in Steam first.'
      ).textContent
    ).toBe('No Steam library folders found — add a drive in Steam first.')
    expect(screen.queryByRole('combobox')).toBeNull()
  })

  it('keeps the single-library notice with its path', () => {
    renderSelector([{ path: '/steam/library', free_bytes: null }])

    expect(
      screen.getByText('This game will be installed on your Steam library')
        .textContent
    ).toBe('This game will be installed on your Steam library')
    expect(screen.getByText('/steam/library').textContent).toBe(
      '/steam/library'
    )
  })

  it('marks a library that belongs to Windows Steam', () => {
    renderSelector([
      {
        path: '/wine/drive_c/Steam',
        free_bytes: null,
        source: 'windows'
      }
    ])

    expect(screen.getByText('/wine/drive_c/Steam (Windows Steam)')).toBeTruthy()
  })

  it('shows the provided message and actions when no library exists', () => {
    renderSelector([], {
      emptyMessage: 'Windows Steam is not installed.',
      emptyActions: <button>Install Windows Steam</button>
    })

    expect(screen.getByText('Windows Steam is not installed.')).toBeTruthy()
    expect(
      screen.getByRole('button', { name: 'Install Windows Steam' })
    ).toBeTruthy()
  })
})
