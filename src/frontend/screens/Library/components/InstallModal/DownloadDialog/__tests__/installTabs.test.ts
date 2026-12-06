import { getVisibleInstallTabs } from '../installTabs'

describe('getVisibleInstallTabs', () => {
  it('always starts with installation', () => {
    expect(
      getVisibleInstallTabs({
        hasComponents: false,
        hasDlcs: false,
        hasWine: false
      })
    ).toEqual(['installation'])
  })

  it.each`
    components | dlcs     | wine     | expected
    ${true}    | ${false} | ${false} | ${['installation', 'components']}
    ${false}   | ${true}  | ${false} | ${['installation', 'dlcs']}
    ${false}   | ${false} | ${true}  | ${['installation', 'wine']}
    ${true}    | ${true}  | ${true}  | ${['installation', 'components', 'dlcs', 'wine']}
  `(
    'components=$components dlcs=$dlcs wine=$wine',
    ({ components, dlcs, wine, expected }) => {
      expect(
        getVisibleInstallTabs({
          hasComponents: components,
          hasDlcs: dlcs,
          hasWine: wine
        })
      ).toEqual(expected)
    }
  )
})
