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

beforeEach(async () => {
  window.localStorage.clear()
  onProgressUpdate.mockImplementation((listener) => {
    progressListener = listener
  })
  const { clearInstallProgress } = await import('../../state/InstallProgress')
  act(() => clearInstallProgress('game-1', 'legendary'))
})

function sendProgress(percent: number) {
  act(() =>
    progressListener!(
      {},
      {
        appName: 'game-1',
        runner: 'legendary',
        status: 'installing',
        progress: { percent, eta: '00:01:00', bytes: 1 }
      }
    )
  )
}

async function clearProgress() {
  const { clearInstallProgress } = await import('../../state/InstallProgress')
  act(() => clearInstallProgress('game-1', 'legendary'))
}

describe('hasProgress', () => {
  it('does not regress when a late update reports a lower percent', async () => {
    const { hasProgress } = await import('../hasProgress')
    const { result } = renderHook(() => hasProgress('game-1', 'legendary'))

    sendProgress(50)
    expect(result.current[0].percent).toBe(50)

    sendProgress(7)
    expect(result.current[0].percent).toBe(50)

    sendProgress(60)
    expect(result.current[0].percent).toBe(60)
  })

  it('does not reset the clamp on a zero update within the same sequence', async () => {
    const { hasProgress } = await import('../hasProgress')
    const { result } = renderHook(() => hasProgress('game-1', 'legendary'))

    sendProgress(80)
    expect(result.current[0].percent).toBe(80)

    sendProgress(0)
    expect(result.current[0].percent).toBe(80)
  })

  it('shows a low percent from a new install after the previous one was cleared', async () => {
    const { hasProgress } = await import('../hasProgress')
    const { result } = renderHook(() => hasProgress('game-1', 'legendary'))

    sendProgress(80)
    expect(result.current[0].percent).toBe(80)

    await clearProgress()

    // No zero update and no stored previous progress: the new sequence
    // starts from its own counter once the store entry was cleared.
    sendProgress(5)
    expect(result.current[0].percent).toBe(5)
  })
})
