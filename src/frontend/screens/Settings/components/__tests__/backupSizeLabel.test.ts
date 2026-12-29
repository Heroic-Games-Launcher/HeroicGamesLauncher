import { backupSizeLabel } from '../backupSizeLabel'

describe('backupSizeLabel', () => {
  it('renders binary presets', () => {
    expect(backupSizeLabel(1, 'mib')).toBe('1\u00A0GiB')
    expect(backupSizeLabel(5, 'mib')).toBe('5\u00A0GiB')
  })

  it('renders decimal presets', () => {
    expect(backupSizeLabel(1, 'mb')).toBe('1.1\u00A0GB')
  })
})
