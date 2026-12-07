import { logWarning, LogPrefix } from 'backend/logger'
import { HUMBLE_API_BASE, HUMBLE_REQUEST_HEADER, OrderMap } from './constants'
import { HumbleBundleUser } from './user'

async function fetchJson<T>(url: string, cookie: string): Promise<T> {
  const response = await fetch(url, {
    redirect: 'manual',
    headers: {
      cookie,
      'X-Requested-By': HUMBLE_REQUEST_HEADER,
      Accept: 'application/json'
    }
  })
  const contentType = response.headers.get('content-type') || ''

  if (!response.ok || !contentType.includes('application/json')) {
    throw new Error(
      `Humble order API unavailable (status ${response.status}, content-type ${contentType})`
    )
  }

  return (await response.json()) as T
}

async function mapConcurrent<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let next = 0
  const workers = Array.from(
    { length: Math.min(limit, items.length) },
    async () => {
      while (next < items.length) {
        const index = next++
        results[index] = await fn(items[index])
      }
    }
  )
  await Promise.all(workers)
  return results
}

async function getOrderKeys(cookie: string): Promise<string[]> {
  const orders = await fetchJson<{ gamekey: string }[]>(
    `${HUMBLE_API_BASE}/api/v1/user/order`,
    cookie
  )
  if (!Array.isArray(orders)) {
    throw new Error('Unexpected Humble order payload')
  }
  return orders.map((order) => order.gamekey)
}

/**
 * The public order API was retired by Humble. This module is the only place
 * that talks to it so a replacement source can be plugged in without touching
 * the install/launch code.
 */
export async function fetchOrderMap(): Promise<OrderMap> {
  const cookie = await HumbleBundleUser.getCookies()
  if (!cookie) {
    throw new Error('No Humble session cookie available')
  }

  logWarning(
    'Requesting Humble orders from the legacy API',
    LogPrefix.HumbleBundle
  )

  const keys = await getOrderKeys(cookie)
  const batchSize = 10
  const batches: string[][] = []
  for (let index = 0; index < keys.length; index += batchSize) {
    batches.push(keys.slice(index, index + batchSize))
  }

  const batchResults = await mapConcurrent(batches, 4, async (batch) => {
    const keysQuery = batch
      .map((key) => `gamekeys=${encodeURIComponent(key)}`)
      .join('&')
    return fetchJson<OrderMap>(
      `${HUMBLE_API_BASE}/api/v1/orders?all_tpkds=true&${keysQuery}`,
      cookie
    )
  })

  return Object.assign({}, ...batchResults)
}
