/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen } from '@testing-library/react'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'

import { TableInput } from '..'

const longKey = '/home/some-user/.local/bin/a-rather-long-wrapper-script'
const longValue = '--some-option="a path with spaces/and a long argument"'

async function renderTableInput() {
  const i18n = createInstance()
  await i18n.init({
    lng: 'en',
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
    resources: {},
    react: { useSuspense: false }
  })

  return render(
    <I18nextProvider i18n={i18n}>
      <TableInput
        label="Wrapper command:"
        htmlId="wrapperOptions"
        header={{ key: 'Wrapper', value: 'Arguments' }}
        rows={[{ key: longKey, value: longValue }]}
        onChange={jest.fn()}
      />
    </I18nextProvider>
  )
}

describe('TableInput row tooltip', () => {
  it('exposes the full truncated key and value as title', async () => {
    const { container } = await renderTableInput()

    expect(
      container.querySelector('.tableFieldWrapper__key')?.getAttribute('title')
    ).toBe(longKey)
    expect(
      container
        .querySelector('.tableFieldWrapper__value')
        ?.getAttribute('title')
    ).toBe(longValue)
  })

  it('exposes the full value as title on the inputs when editing', async () => {
    await renderTableInput()

    fireEvent.click(screen.getByTitle('Edit'))

    expect(screen.getByDisplayValue(longKey).getAttribute('title')).toBe(
      longKey
    )
    expect(screen.getByDisplayValue(longValue).getAttribute('title')).toBe(
      longValue
    )
  })
})
