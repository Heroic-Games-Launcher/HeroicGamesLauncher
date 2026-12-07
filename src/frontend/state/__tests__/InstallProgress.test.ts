/**
 * @jest-environment jsdom
 */
import { act, renderHook } from '@testing-library/react'
import type { GameStatus } from 'common/types'

let progressListener: ((e: unknown, payload: GameStatus) => void) | undefined

const onProgressUpdate = jest.fn(
  (listener: (e: unknown, payload: GameStatus) => void) => {
    progressListener = listener
  }
)

beforeAll(() => {
  Object.assign(window, { api: { onProgressUpdate } })
})

beforeEach(() => {
  onProgressUpdate.mockImplementation((listener) => {
    progressListener = listener
  })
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

describe('clearInstallProgress', () => {
  it('drops the stored progress so the next install starts from zero', async () => {
    const { useInstallProgress, clearInstallProgress } =
      await import('../InstallProgress')

    act(() =>
      progressListener!(
        {},
        {
          appName: 'clearable',
          runner: 'steam',
          status: 'installing',
          progress: { percent: 70, eta: '00:01:00' }
        }
      )
    )

    const { result } = renderHook(() =>
      useInstallProgress((state) => state['clearable_steam'])
    )
    expect(result.current?.percent).toBe(70)

    act(() => clearInstallProgress('clearable', 'steam'))

    expect(result.current).toBeUndefined()
  })
})
