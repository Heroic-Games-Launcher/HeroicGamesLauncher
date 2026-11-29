import { getProgressSummary } from '../getProgressSummary'

describe('getProgressSummary', () => {
  it('renders the downloaded amount and percent in MiB', () => {
    expect(
      getProgressSummary({ bytes: 512.3, percent: 45, eta: '' }, 'mib')
    ).toBe('(512.3\u00A0MiB · 45%)')
  })

  it('converts the amount when decimal units are selected', () => {
    expect(
      getProgressSummary({ bytes: 512.3, percent: 45, eta: '' }, 'mb')
    ).toBe('(537.2\u00A0MB · 45%)')
  })

  it('re-formats an already completed row when the units change', () => {
    const completed = { bytes: 512.3, percent: 100, eta: '' }

    expect(getProgressSummary(completed, 'mib')).toBe('(512.3\u00A0MiB · 100%)')
    expect(getProgressSummary(completed, 'mb')).toBe('(537.2\u00A0MB · 100%)')
  })

  it('drops the value segment when the runner reported no bytes', () => {
    expect(getProgressSummary({ percent: 45, eta: '' }, 'mib')).toBe('(45%)')
  })

  it('still shows a percent when none was reported', () => {
    expect(getProgressSummary({ eta: '' }, 'mib')).toBe('(0%)')
  })
})
