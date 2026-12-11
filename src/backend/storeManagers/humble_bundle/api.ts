import { session } from 'electron'
import {
  HumbleActionIds,
  HumbleDownloadVariant,
  HumbleLibraryItem
} from 'common/types/humble_bundle'
import { LogPrefix, logInfo, logWarning } from 'backend/logger'
import {
  decodeFlightHtml,
  extractChunkUrls,
  extractJsonAfter,
  parseActionId,
  parseFlightPayload
} from './flight'
import {
  HUMBLE_ACTION_CACHE_TTL,
  HUMBLE_FILTER_ACTION,
  HUMBLE_LIBRARY_URL,
  HUMBLE_SIGNED_ACTION
} from './constants'
import { configStore } from './electronStores'

function humbleSession() {
  return session.fromPartition('persist:humble-bundle')
}

async function fetchText(url: string, init?: RequestInit): Promise<string> {
  const response = await humbleSession().fetch(url, init)
  if (!response.ok) {
    throw new Error(`Humble request failed (${response.status}): ${url}`)
  }
  return response.text()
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

async function discoverActionId(
  html: string,
  actionName: string
): Promise<string> {
  const chunks = extractChunkUrls(html)
  logInfo(
    [
      'Looking for Humble action',
      actionName,
      'in',
      `${chunks.length}`,
      'chunks'
    ],
    LogPrefix.HumbleBundle
  )

  const results = await mapConcurrent(chunks, 6, async (chunk) => {
    try {
      const js = await fetchText(chunk)
      return parseActionId(js, actionName)
    } catch {
      return undefined
    }
  })

  const actionId = results.find(Boolean)
  if (!actionId) {
    throw new Error(`Humble action not found: ${actionName}`)
  }
  return actionId
}

function getActionIds(): HumbleActionIds | undefined {
  return configStore.get_nodefault('actionIds')
}

function isFresh(timestamp: number | undefined): boolean {
  return Boolean(timestamp && Date.now() - timestamp < HUMBLE_ACTION_CACHE_TTL)
}

function rememberActions(patch: Partial<HumbleActionIds>) {
  configStore.set('actionIds', {
    ...getActionIds(),
    ...patch
  })
}

async function getFilterActionId(): Promise<string> {
  const cached = getActionIds()
  if (cached?.filterActionId && isFresh(cached.filterFetchedAt)) {
    return cached.filterActionId
  }

  const html = await fetchText(HUMBLE_LIBRARY_URL)
  const actionId = await discoverActionId(html, HUMBLE_FILTER_ACTION)
  rememberActions({
    filterActionId: actionId,
    filterFetchedAt: Date.now()
  })
  return actionId
}

async function getSignedActionId(
  detailHtml?: string,
  itemId?: string
): Promise<string> {
  const cached = getActionIds()
  if (cached?.signedActionId && isFresh(cached.signedFetchedAt)) {
    return cached.signedActionId
  }

  if (!detailHtml && !itemId) {
    throw new Error(
      'Cannot discover the Humble signed-url action without an item'
    )
  }
  const html =
    detailHtml ?? (await fetchText(`${HUMBLE_LIBRARY_URL}/content/${itemId}`))
  const actionId = await discoverActionId(html, HUMBLE_SIGNED_ACTION)
  rememberActions({
    signedActionId: actionId,
    signedFetchedAt: Date.now()
  })
  return actionId
}

interface RawLibraryItem {
  id?: string
  contentId?: string
  title?: string
  subTitle?: string
  type?: string
  deliveryMethods?: string[]
}

function toLibraryItem(raw: RawLibraryItem): HumbleLibraryItem | undefined {
  if (!raw.id || !raw.contentId || !raw.title) {
    return undefined
  }
  return {
    id: raw.id,
    contentId: raw.contentId,
    title: raw.title,
    subTitle: raw.subTitle,
    type: raw.type ?? '',
    deliveryMethods: raw.deliveryMethods ?? [],
    downloads: []
  }
}

export async function fetchLibraryItems(): Promise<HumbleLibraryItem[]> {
  const actionId = await getFilterActionId()

  const form = new FormData()
  form.append('_1_requestId', '1')
  form.append('_1_query', '')
  form.append('_1_sort', 'mostRecent')
  form.append('_1_cursor', '0')
  form.append('_1_page', '1')
  form.append('_1_limit', '500')
  form.append('_1_hideRevealed', 'false')
  form.append('_1_hideExpired', 'false')
  form.append('_1_dateExpires', '')
  form.append(
    '0',
    JSON.stringify([
      {
        results: [],
        pagination: { page: 1, totalPages: 1, totalDocs: 0 },
        success: true
      },
      '$K1'
    ])
  )

  let text: string
  try {
    text = await fetchText(HUMBLE_LIBRARY_URL, {
      method: 'POST',
      headers: {
        'Next-Action': actionId,
        Accept: 'text/x-component'
      },
      body: form
    })
  } catch (error) {
    rememberActions({ filterActionId: undefined, filterFetchedAt: undefined })
    throw error
  }

  const payload = parseFlightPayload(text) as
    | { results?: RawLibraryItem[] }
    | undefined
  if (!payload?.results) {
    throw new Error('Unexpected Humble library response')
  }

  return payload.results
    .filter(
      (item) =>
        item.type === 'download_drm_free' ||
        item.deliveryMethods?.includes('download')
    )
    .map(toLibraryItem)
    .filter((item): item is HumbleLibraryItem => Boolean(item))
}

export async function fetchItemDownloads(
  itemId: string
): Promise<HumbleDownloadVariant[]> {
  const html = await fetchText(`${HUMBLE_LIBRARY_URL}/content/${itemId}`)

  const flight = decodeFlightHtml(html)
  const item = extractJsonAfter(flight, '"userLibraryItem":') as
    | {
        entitlements?: {
          downloads?: Array<{
            downloads?: HumbleDownloadVariant[]
          }>
        }
      }
    | undefined

  const entitlements = item?.entitlements?.downloads ?? []
  const variants = entitlements.flatMap(
    (entitlement) => entitlement.downloads ?? []
  )

  if (variants.length) {
    await getSignedActionId(html)
  }

  return variants
}

export async function fetchSignedUrls(
  itemId: string
): Promise<Record<string, Record<string, Record<string, string>>>> {
  const actionId = await getSignedActionId(undefined, itemId)

  let text: string
  try {
    text = await fetchText(`${HUMBLE_LIBRARY_URL}/content/${itemId}`, {
      method: 'POST',
      headers: {
        'Next-Action': actionId,
        'Content-Type': 'text/plain;charset=UTF-8',
        Accept: 'text/x-component'
      },
      body: JSON.stringify([[itemId]])
    })
  } catch (error) {
    rememberActions({ signedActionId: undefined, signedFetchedAt: undefined })
    throw error
  }

  const payload = parseFlightPayload(text) as
    | {
        ok?: boolean
        code?: string
        data?: {
          signedUrls?: Record<string, Record<string, Record<string, string>>>
        }
      }
    | undefined

  if (!payload?.ok || !payload.data?.signedUrls) {
    logWarning(
      ['Could not get signed Humble URLs:', JSON.stringify(payload)],
      LogPrefix.HumbleBundle
    )

    if (payload?.code === 'not_authenticated') {
      configStore.delete('userData')
      configStore.set('isLoggedIn', false)
      throw new Error('Humble session expired. Log in again to continue.')
    }

    throw new Error('Humble did not return signed download URLs')
  }

  return payload.data.signedUrls
}
