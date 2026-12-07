/**
 * @jest-environment jsdom
 */
const onProgressUpdate = jest.fn()

beforeAll(() => {
  Object.assign(window, { api: { onProgressUpdate } })
})

describe('mergeProgress', () => {
  it('keeps the highest percent when a resumed download reports lower', async () => {
    const { mergeProgress } = await import('../InstallProgress')

    expect(
      mergeProgress(
        { percent: 60, eta: '00:10:00' },
        { percent: 10, eta: '00:01:00' }
      )
    ).toEqual({ percent: 60, eta: '00:01:00' })
  })

  it('accepts a higher percent', async () => {
    const { mergeProgress } = await import('../InstallProgress')

    expect(
      mergeProgress({ percent: 60, eta: '' }, { percent: 80, eta: '' }).percent
    ).toBe(80)
  })

  it('uses the new progress when there is nothing stored', async () => {
    const { mergeProgress } = await import('../InstallProgress')

    expect(mergeProgress(undefined, { percent: 10, eta: '' }).percent).toBe(10)
  })
})
