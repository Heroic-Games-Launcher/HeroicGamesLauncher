import { dlcSelectionArgs, dryRunDlcs } from '../install_dlcs'

describe('dryRunDlcs', () => {
  it('is empty for older Aurelia', () => {
    expect(dryRunDlcs({})).toEqual([])
  })

  it('keeps owned and unknown DLCs with their sizes', () => {
    expect(
      dryRunDlcs({
        dlcs: [
          {
            app_id: 2,
            name: 'Expansion',
            download_size: 3,
            disk_size: 4,
            owned: true
          },
          {
            app_id: 5,
            name: null,
            download_size: 1,
            disk_size: 1,
            owned: null
          },
          {
            app_id: 6,
            name: 'Not owned',
            download_size: 1,
            disk_size: 1,
            owned: false
          }
        ]
      })
    ).toEqual([
      { app_name: '2', title: 'Expansion', download_size: 3, disk_size: 4 },
      { app_name: '5', title: '5', download_size: 1, disk_size: 1 }
    ])
  })
})

describe('dlcSelectionArgs', () => {
  it('passes nothing when no DLC is skipped', () => {
    expect(dlcSelectionArgs(['2', '5'])).toEqual([])
    expect(dlcSelectionArgs([], [])).toEqual([])
  })

  it('lists the kept DLCs', () => {
    expect(dlcSelectionArgs(['2', '5'], ['6'])).toEqual(['--dlcs', '2,5'])
  })

  it('skips all DLCs when none are kept', () => {
    expect(dlcSelectionArgs([], ['2', '5'])).toEqual(['--skip-dlcs'])
  })
})
