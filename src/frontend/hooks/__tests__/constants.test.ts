/**
 * @jest-environment jsdom
 */
import type { TFunction } from 'i18next'
import { getStatusLabel } from '../constants'

const t = ((key: string, fallback?: string) =>
  fallback ?? key) as unknown as TFunction<'gamepage'>

describe('getStatusLabel', () => {
  it('shows the download percent while installing', () => {
    expect(
      getStatusLabel({
        status: 'installing',
        t,
        runner: 'legendary',
        percent: 42
      })
    ).toBe('Downloading 42%')
  })

  it('shows paused instead of a percent while the install is paused', () => {
    expect(
      getStatusLabel({
        status: 'installing',
        t,
        runner: 'legendary',
        percent: 42,
        statusContext: 'paused'
      })
    ).toBe('Paused')

    expect(
      getStatusLabel({
        status: 'updating',
        t,
        runner: 'legendary',
        percent: 42,
        statusContext: 'paused'
      })
    ).toBe('Paused')
  })
})
