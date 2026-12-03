import { AxiosError, AxiosHeaders } from 'axios'
import {
  PCGamingWikiRateLimitedError,
  RequestLimiter,
  parseRetryAfter,
  pcgamingWikiUserAgent
} from '../client'

function fakeClock(start = 0) {
  let time = start
  const sleeps: number[] = []
  return {
    now: () => time,
    sleep: (ms: number) => {
      sleeps.push(ms)
      time += ms
      return Promise.resolve()
    },
    advance: (ms: number) => {
      time += ms
    },
    sleeps
  }
}

function tooManyRequests(retryAfter?: string) {
  const headers = new AxiosHeaders()
  if (retryAfter !== undefined) headers.set('retry-after', retryAfter)
  return new AxiosError('Too Many Requests', '429', undefined, undefined, {
    status: 429,
    statusText: 'Too Many Requests',
    headers,
    config: { headers: new AxiosHeaders() },
    data: null
  })
}

describe('RequestLimiter', () => {
  it('lets requests through up to the limit without waiting', async () => {
    const clock = fakeClock()
    const limiter = new RequestLimiter({ limit: 3, windowMs: 1000, ...clock })

    await limiter.acquire()
    await limiter.acquire()
    await limiter.acquire()

    expect(clock.sleeps).toEqual([])
  })

  it('waits for the oldest request to leave the window', async () => {
    const clock = fakeClock()
    const limiter = new RequestLimiter({ limit: 2, windowMs: 1000, ...clock })

    await limiter.acquire()
    clock.advance(300)
    await limiter.acquire()
    await limiter.acquire()

    expect(clock.sleeps).toEqual([700])
    expect(clock.now()).toBe(1000)
  })

  it('serves waiting requests in arrival order', async () => {
    const clock = fakeClock()
    const limiter = new RequestLimiter({ limit: 1, windowMs: 1000, ...clock })
    const order: number[] = []

    await Promise.all(
      [1, 2, 3].map(async (id) => {
        await limiter.acquire()
        order.push(id)
      })
    )

    expect(order).toEqual([1, 2, 3])
    expect(clock.now()).toBe(2000)
  })

  it('fails fast while blocked and recovers afterwards', async () => {
    const clock = fakeClock(10_000)
    const limiter = new RequestLimiter({ limit: 30, windowMs: 1000, ...clock })

    limiter.blockUntil(15_000)
    await expect(limiter.acquire()).rejects.toBeInstanceOf(
      PCGamingWikiRateLimitedError
    )

    clock.advance(5_000)
    await expect(limiter.acquire()).resolves.toBeUndefined()
  })
})

describe('parseRetryAfter', () => {
  const now = Date.parse('2026-11-28T12:00:00Z')

  it('reads a delay in seconds', () => {
    expect(parseRetryAfter('120', now)).toBe(now + 120_000)
  })

  it('reads an HTTP date', () => {
    expect(parseRetryAfter('Sat, 28 Nov 2026 12:05:00 GMT', now)).toBe(
      now + 5 * 60_000
    )
  })

  it('never returns a time in the past', () => {
    expect(parseRetryAfter('Sat, 28 Nov 2026 11:00:00 GMT', now)).toBe(now)
  })

  it('ignores missing or invalid values', () => {
    expect(parseRetryAfter(undefined, now)).toBeNull()
    expect(parseRetryAfter('', now)).toBeNull()
    expect(parseRetryAfter('soon', now)).toBeNull()
    expect(parseRetryAfter('-5', now)).toBeNull()
  })
})

describe('pcgamingWikiUserAgent', () => {
  it('names Heroic, its website, a contact and the Electron version', () => {
    expect(pcgamingWikiUserAgent('3.0.0', '45.1.0')).toBe(
      'HeroicGamesLauncher/3.0.0 (https://heroicgameslauncher.com; contact@heroicgameslauncher.com) Electron/45.1.0'
    )
  })
})

describe('pcgwGet', () => {
  afterEach(() => jest.restoreAllMocks())

  function loadClient() {
    let loaded:
      | {
          pcgwGet: (typeof import('../client'))['pcgwGet']
          http: (typeof import('backend/utils'))['axiosClient']
        }
      | undefined
    jest.isolateModules(() => {
      loaded = {
        pcgwGet:
          jest.requireActual<typeof import('../client')>('../client').pcgwGet,
        http: jest.requireActual<typeof import('backend/utils')>(
          'backend/utils'
        ).axiosClient
      }
    })
    return loaded!
  }

  it('sends the Heroic user agent', async () => {
    const { pcgwGet, http } = loadClient()
    const get = jest
      .spyOn(http, 'get')
      .mockResolvedValueOnce({ data: { ok: true } })

    await pcgwGet('https://www.pcgamingwiki.com/w/api.php?action=query')

    const [url, config] = get.mock.calls[0]
    expect(url).toBe('https://www.pcgamingwiki.com/w/api.php?action=query')
    expect(config?.headers?.['User-Agent']).toMatch(
      /^HeroicGamesLauncher\/\S+ \(https:\/\/heroicgameslauncher\.com; contact@heroicgameslauncher\.com\) Electron\/\S+$/
    )
  })

  it('stops sending requests after a 429 until Retry-After passes', async () => {
    const { pcgwGet, http } = loadClient()
    const get = jest
      .spyOn(http, 'get')
      .mockRejectedValueOnce(tooManyRequests('60'))

    await expect(pcgwGet('https://www.pcgamingwiki.com/a')).rejects.toThrow(
      'Too Many Requests'
    )
    await expect(pcgwGet('https://www.pcgamingwiki.com/b')).rejects.toThrow(
      'PCGamingWiki asked to wait'
    )
    expect(get).toHaveBeenCalledTimes(1)
  })
})
