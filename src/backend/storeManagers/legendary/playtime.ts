import { axiosClient } from 'backend/utils'

export const EPIC_PLAYTIME_HOST =
  'https://library-service.live.use1a.on.epicgames.com'

interface EpicPlaytimeTotal {
  artifactId?: unknown
  totalTime?: unknown
}

interface EpicPlaytimeSessionBody {
  machineId: string
  artifactId: string
  startTime: string
  endTime: string
  startSegment: boolean
  endSegment: boolean
}

const CACHE_LIFESPAN = 5 * 60 * 1000

let cache:
  | { accountId: string; totals: Record<string, number>; timestamp: number }
  | undefined

export function parsePlaytimeTotals(list: unknown): Record<string, number> {
  const totals: Record<string, number> = {}

  if (!Array.isArray(list)) {
    return totals
  }

  for (const entry of list as EpicPlaytimeTotal[]) {
    if (
      !entry ||
      typeof entry.artifactId !== 'string' ||
      typeof entry.totalTime !== 'number' ||
      !Number.isFinite(entry.totalTime) ||
      entry.totalTime < 0
    ) {
      continue
    }

    totals[entry.artifactId] = Math.floor(entry.totalTime / 60)
  }

  return totals
}

export function buildPlaytimeSession(
  appName: string,
  startTime: Date,
  endTime: Date,
  machineId: string
): EpicPlaytimeSessionBody {
  return {
    machineId,
    artifactId: appName,
    startTime: startTime.toISOString(),
    endTime: endTime.toISOString(),
    startSegment: true,
    endSegment: true
  }
}

export function isRetryableStatus(status: number | undefined): boolean {
  if (!status) {
    return true
  }

  return status === 401 || status === 429 || status >= 500
}

export async function getPlaytimeTotals(
  token: string,
  accountId: string,
  options?: { forceRefresh?: boolean }
): Promise<Record<string, number>> {
  const now = Date.now()

  if (
    !options?.forceRefresh &&
    cache?.accountId === accountId &&
    now - cache.timestamp < CACHE_LIFESPAN
  ) {
    return cache.totals
  }

  const response = await axiosClient.get<EpicPlaytimeTotal[]>(
    `${EPIC_PLAYTIME_HOST}/library/api/public/playtime/account/${accountId}/all`,
    {
      headers: {
        Authorization: `Bearer ${token}`
      }
    }
  )

  const totals = parsePlaytimeTotals(response.data)
  cache = { accountId, totals, timestamp: now }
  return totals
}

export async function postPlaytimeSession(
  token: string,
  accountId: string,
  body: EpicPlaytimeSessionBody
): Promise<number> {
  const response = await axiosClient.put(
    `${EPIC_PLAYTIME_HOST}/library/api/public/playtime/account/${accountId}`,
    body,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    }
  )

  return response.status
}
