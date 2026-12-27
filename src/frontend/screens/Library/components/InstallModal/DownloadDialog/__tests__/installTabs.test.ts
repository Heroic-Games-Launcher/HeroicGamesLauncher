import {
  getDlcMasterState,
  getVisibleInstallTabs,
  selectedInstallSize,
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

describe('selectedInstallSize', () => {
  const base = { download_size: 10, disk_size: 20 }
  const dlcs = [
    { app_name: '2', download_size: 1, disk_size: 2 },
    { app_name: '3', download_size: 4, disk_size: 8 },
    { app_name: '4' }
  ]

  it('adds only the picked DLCs', () => {
    expect(selectedInstallSize(base, dlcs, ['3', '4'])).toEqual({
      download_size: 14,
      disk_size: 28
    })
  })

  it('is the base size with no DLCs', () => {
    expect(selectedInstallSize(base, dlcs, [])).toEqual(base)
  })
})
