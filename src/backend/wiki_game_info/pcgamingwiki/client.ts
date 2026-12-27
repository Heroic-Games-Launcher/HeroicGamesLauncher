import { app } from 'electron'
import {
  isAxiosError,
  type AxiosRequestConfig,
  type AxiosResponse
} from 'axios'
import { axiosClient } from 'backend/utils'

const WEBSITE_URL = 'https://heroicgameslauncher.com'
const CONTACT_EMAIL = 'contact@heroicgameslauncher.com'
const REQUESTS_PER_WINDOW = 30
const WINDOW_MS = 60_000
const DEFAULT_RETRY_AFTER_MS = WINDOW_MS

export class PCGamingWikiRateLimitedError extends Error {
  constructor(readonly retryAt: number) {
    super(`PCGamingWiki asked to wait until ${new Date(retryAt).toISOString()}`)
    this.name = 'PCGamingWikiRateLimitedError'
  }
}

interface LimiterOptions {
  limit?: number
  windowMs?: number
  now?: () => number
  sleep?: (ms: number) => Promise<void>
}

const wait = async (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms))

export class RequestLimiter {
  private readonly limit: number
  private readonly windowMs: number
  private readonly now: () => number
  private readonly sleep: (ms: number) => Promise<void>
  private readonly sentAt: number[] = []
  private blockedUntil = 0
  private queue: Promise<void> = Promise.resolve()

  constructor({
    limit = REQUESTS_PER_WINDOW,
    windowMs = WINDOW_MS,
    now = Date.now,
    sleep = wait
  }: LimiterOptions = {}) {
    this.limit = limit
    this.windowMs = windowMs
    this.now = now
    this.sleep = sleep
  }

  async acquire(): Promise<void> {
    const turn = this.queue.then(async () => this.takeSlot())
    this.queue = turn.catch(() => undefined)
    return turn
  }

  blockUntil(timestamp: number) {
    this.blockedUntil = Math.max(this.blockedUntil, timestamp)
  }

  private async takeSlot(): Promise<void> {
    for (;;) {
      const now = this.now()
      if (this.blockedUntil > now) {
        throw new PCGamingWikiRateLimitedError(this.blockedUntil)
      }

      while (this.sentAt.length && now - this.sentAt[0] >= this.windowMs) {
        this.sentAt.shift()
      }

      if (this.sentAt.length < this.limit) {
        this.sentAt.push(now)
        return
      }

      await this.sleep(this.windowMs - (now - this.sentAt[0]))
    }
  }
}

export function parseRetryAfter(
  header: unknown,
  now = Date.now()
): number | null {
  if (typeof header !== 'string' || header.trim() === '') return null

  if (/^\s*-?\d+(\.\d+)?\s*$/.test(header)) {
    const seconds = Number(header)
    return seconds >= 0 ? now + seconds * 1000 : null
  }

  const date = Date.parse(header)
  return Number.isNaN(date) ? null : Math.max(date, now)
}

export function pcgamingWikiUserAgent(
  version = app.getVersion(),
  electronVersion = process.versions.electron
) {
  return `HeroicGamesLauncher/${version} (${WEBSITE_URL}; ${CONTACT_EMAIL}) Electron/${electronVersion}`
}

const limiter = new RequestLimiter()
// AppleGamingWiki is a separate MediaWiki install with its own limits, but the
// same etiquette applies: identify the app and stay well below their cap.
const appleGamingWikiLimiter = new RequestLimiter()

async function throttledGet<T>(
  requestLimiter: RequestLimiter,
  url: string,
  config?: AxiosRequestConfig
): Promise<AxiosResponse<T>> {
  await requestLimiter.acquire()

  try {
    return await axiosClient.get<T>(url, {
      ...config,
      headers: { 'User-Agent': pcgamingWikiUserAgent(), ...config?.headers }
    })
  } catch (error) {
    if (isAxiosError(error) && error.response?.status === 429) {
      const now = Date.now()
      requestLimiter.blockUntil(
        parseRetryAfter(error.response.headers['retry-after'], now) ??
          now + DEFAULT_RETRY_AFTER_MS
      )
    }
    throw error
  }
}

export async function pcgwGet<T>(
  url: string,
  config?: AxiosRequestConfig
): Promise<AxiosResponse<T>> {
  return throttledGet<T>(limiter, url, config)
}

export async function agwGet<T>(
  url: string,
  config?: AxiosRequestConfig
): Promise<AxiosResponse<T>> {
  return throttledGet<T>(appleGamingWikiLimiter, url, config)
}
