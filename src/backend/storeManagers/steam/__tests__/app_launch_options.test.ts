import { runAurelia } from '../aurelia'
import { fetchAppLaunchOptions } from '../app_launch_options'

jest.mock('../aurelia', () => ({ runAurelia: jest.fn() }))

const options = [{ id: '0', executable: 'game.exe' }]
const mockRun = jest.mocked(runAurelia)

describe('fetchAppLaunchOptions', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    mockRun.mockReset()
    mockRun.mockResolvedValue({ app_id: 1, launch_options: options })
  })
  afterEach(() => {
    jest.runAllTimers()
    jest.useRealTimers()
  })

  it('shares one request between overlapping callers', async () => {
    const results = await Promise.all([
      fetchAppLaunchOptions('1'),
      fetchAppLaunchOptions('1')
    ])
    expect(results).toEqual([options, options])
    expect(mockRun).toHaveBeenCalledTimes(1)
  })

  it('asks separately for each game', async () => {
    await Promise.all([fetchAppLaunchOptions('1'), fetchAppLaunchOptions('2')])
    expect(mockRun).toHaveBeenCalledTimes(2)
  })

  it('reuses a reply for 30 seconds', async () => {
    await fetchAppLaunchOptions('1')
    jest.advanceTimersByTime(29_000)
    await fetchAppLaunchOptions('1')
    expect(mockRun).toHaveBeenCalledTimes(1)

    jest.advanceTimersByTime(1_000)
    await fetchAppLaunchOptions('1')
    expect(mockRun).toHaveBeenCalledTimes(2)
  })

  it('asks again after an empty reply', async () => {
    mockRun.mockResolvedValueOnce({ app_id: 1, launch_options: [] })
    expect(await fetchAppLaunchOptions('1')).toEqual([])
    expect(await fetchAppLaunchOptions('1')).toEqual(options)
  })

  it('asks again after a failure', async () => {
    mockRun.mockRejectedValueOnce(new Error('offline'))
    await expect(fetchAppLaunchOptions('1')).rejects.toThrow('offline')
    expect(await fetchAppLaunchOptions('1')).toEqual(options)
  })
})
