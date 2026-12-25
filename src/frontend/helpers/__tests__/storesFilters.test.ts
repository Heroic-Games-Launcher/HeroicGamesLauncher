import {
  defaultStoresFilters,
  normalizeStoresFilters,
  withStoreEnabled
} from '../storesFilters'

describe('normalizeStoresFilters', () => {
  it('defaults every store to enabled when nothing was stored', () => {
    expect(normalizeStoresFilters(null)).toEqual(defaultStoresFilters)
    expect(normalizeStoresFilters(undefined)).toEqual(defaultStoresFilters)
  })

  it('keeps stored choices and defaults stores missing from the stored filters', () => {
    expect(
      normalizeStoresFilters({ legendary: true, gog: false, steam: false })
    ).toEqual({ ...defaultStoresFilters, gog: false, steam: false })
  })
})

describe('withStoreEnabled', () => {
  it('enables the store that was just logged into', () => {
    const filters = withStoreEnabled({ gog: false, legendary: false }, 'gog')

    expect(filters.gog).toBe(true)
  })

  it('keeps the other stored choices intact', () => {
    const filters = withStoreEnabled(
      { gog: false, legendary: false },
      'legendary'
    )

    expect(filters).toEqual({
      ...defaultStoresFilters,
      legendary: true,
      gog: false
    })
  })

  it('defaults every store to enabled when nothing was stored', () => {
    expect(withStoreEnabled(null, 'steam')).toEqual(defaultStoresFilters)
  })
})
