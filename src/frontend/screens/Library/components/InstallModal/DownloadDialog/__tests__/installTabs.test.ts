import {
  getDlcMasterState,
  getVisibleInstallTabs,
  toggleAllDlcs
} from '../installTabs'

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

describe('DLC master state', () => {
  const all = ['a', 'b', 'c']

  it('is none when nothing is selected', () => {
    expect(getDlcMasterState([], all)).toBe('none')
  })

  it('is partial when some are selected', () => {
    expect(getDlcMasterState(['a'], all)).toBe('partial')
  })

  it('is all when everything is selected', () => {
    expect(getDlcMasterState(all, all)).toBe('all')
  })

  it('ignores ids that are not in the list', () => {
    expect(getDlcMasterState(['a', 'z'], all)).toBe('partial')
  })

  it('selects everything from none or partial', () => {
    expect(toggleAllDlcs('none', all)).toEqual(all)
    expect(toggleAllDlcs('partial', all)).toEqual(all)
  })

  it('clears the selection when everything is selected', () => {
    expect(toggleAllDlcs('all', all)).toEqual([])
  })
})
