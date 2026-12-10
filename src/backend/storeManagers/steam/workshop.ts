import { sendFrontendMessage } from 'backend/ipc'
import { logError, logWarning, LogPrefix } from 'backend/logger'
import { axiosClient } from 'backend/utils'
import type {
  SteamWorkshopAction,
  SteamWorkshopChange,
  SteamWorkshopCommentPage,
  SteamWorkshopItem,
  SteamWorkshopItemPage,
  SteamWorkshopMedia,
  SteamWorkshopPage,
  SteamWorkshopSort,
  SteamWorkshopStatusEntry,
  SteamWorkshopTagGroup,
  SteamWorkshopUserFiles
} from 'common/types/steam'
import { fetchAureliaInfo, runAurelia } from './aurelia'
import type {
  AureliaProgressEvent,
  AureliaWorkshopBrowseResponse,
  AureliaWorkshopCommentsResponse,
  AureliaWorkshopItem,
  AureliaWorkshopShowResponse,
  AureliaWorkshopStatusResponse
} from './aurelia_types'
import { describeError } from './utils'

const NUMERIC_ID = /^\d+$/

const PUBLISHED_FILE_DETAILS_API =
  'https://api.steampowered.com/ISteamRemoteStorage/GetPublishedFileDetails/v1/'

/** Public Steam Web API row; no key needed. */
interface PublicFileDetails {
  publishedfileid: string
  result: number
  preview_url?: string
  description?: string
  subscriptions?: number
  favorited?: number
  tags?: { tag: string }[]
}

/** Fallback for Aurelia without previews. */
async function fetchPublicDetails(
  ids: string[]
): Promise<Map<string, PublicFileDetails>> {
  const details = new Map<string, PublicFileDetails>()
  if (!ids.length) return details

  const body = new URLSearchParams({ itemcount: String(ids.length) })
  ids.forEach((id, i) => body.append(`publishedfileids[${i}]`, id))
  try {
    const { data } = await axiosClient.post<{
      response?: { publishedfiledetails?: PublicFileDetails[] }
    }>(PUBLISHED_FILE_DETAILS_API, body.toString(), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
    })
    for (const row of data.response?.publishedfiledetails ?? []) {
      if (row.result === 1) details.set(String(row.publishedfileid), row)
    }
  } catch (error) {
    logWarning(
      ['Unable to fetch Workshop previews', String(error)],
      LogPrefix.Steam
    )
  }
  return details
}

async function toWorkshopItems(
  items: AureliaWorkshopItem[]
): Promise<SteamWorkshopItem[]> {
  // Only older Aurelia lacks preview_url
  const missing = items
    .filter((item) => item.preview_url === undefined)
    .map((item) => String(item.id))
  const extra = await fetchPublicDetails(missing)
  return items.map((item) => {
    const id = String(item.id)
    const pub = extra.get(id)
    const votes = (item.votes_up ?? 0) + (item.votes_down ?? 0)
    return {
      id,
      title: item.title,
      previewUrl: item.preview_url || pub?.preview_url || undefined,
      previews: item.previews ?? [],
      description: item.short_description || pub?.description,
      fileSize: item.file_size ?? 0,
      timeCreated: item.time_created || undefined,
      timeUpdated: item.time_updated ?? 0,
      subscriptions: item.subscriptions ?? pub?.subscriptions,
      downloads: item.lifetime_subscriptions || undefined,
      author: item.creator_name || undefined,
      authorId: item.creator_id || undefined,
      favorited: item.favorited ?? pub?.favorited,
      rating:
        votes > 0 && typeof item.vote_score === 'number'
          ? Math.round(item.vote_score * 100) / 10
          : undefined,
      votes: votes || undefined,
      mature: !!item.mature,
      tags: item.tags ?? pub?.tags?.map((t) => t.tag) ?? [],
      isCollection: item.kind === 'Collection'
    }
  })
}

export async function browseWorkshop(
  appId: string,
  options: {
    search?: string
    sort: SteamWorkshopSort
    count: number
    cursor: string
    tags?: string[]
  }
): Promise<SteamWorkshopPage> {
  if (!NUMERIC_ID.test(appId)) throw new Error(`Invalid app id ${appId}`)
  const count = Math.min(100, Math.max(1, Math.round(options.count)))
  const search = options.search?.trim()
  const tags = (options.tags ?? []).flatMap((tag) => ['--tag', tag])
  const page = await runAurelia<AureliaWorkshopBrowseResponse>([
    'workshop',
    'browse',
    appId,
    '--sort',
    options.sort,
    '--count',
    String(count),
    '--cursor',
    options.cursor || '*',
    ...(search ? ['--search', search] : []),
    ...tags
  ])
  return {
    items: await toWorkshopItems(page.items ?? []),
    total: page.total ?? 0,
    nextCursor: page.next_cursor ?? ''
  }
}

const WORKSHOP_BROWSE_PAGE = 'https://steamcommunity.com/workshop/browse/'

interface DeclaredTagGroup {
  name?: string
  tags?: { name?: string; display_name?: string; admin_only?: boolean }[]
}

/** Category groups from the page data. */
export function parseWorkshopTags(html: string): SteamWorkshopTagGroup[] {
  const script = html.match(
    /<script[^>]*id="valve-ssr-data"[^>]*>([\s\S]*?)<\/script>/
  )?.[1]
  if (!script) return []
  const { loaderData = [] } = JSON.parse(script) as { loaderData?: unknown[] }
  for (const entry of loaderData) {
    if (typeof entry !== 'string' || !entry.includes('declaredTags')) continue
    const data = JSON.parse(entry) as {
      declaredTags?: { readytouse_tags?: DeclaredTagGroup[] }
    }
    const groups = data.declaredTags?.readytouse_tags ?? []
    return groups
      .map((group) => ({
        // Unnamed or localization key
        name: group.name && !group.name.startsWith('#') ? group.name : '',
        tags: (group.tags ?? [])
          .filter((tag) => tag.name && !tag.admin_only)
          .map((tag) => ({
            name: tag.name!,
            label: tag.display_name || tag.name!
          }))
      }))
      .filter((group) => group.tags.length)
  }
  return []
}

// Per session, categories rarely change
const tagCache = new Map<string, Promise<SteamWorkshopTagGroup[]>>()

export function getWorkshopTags(
  appId: string
): Promise<SteamWorkshopTagGroup[]> {
  if (!NUMERIC_ID.test(appId)) return Promise.resolve([])
  let cached = tagCache.get(appId)
  if (!cached) {
    cached = axiosClient
      .get<string>(WORKSHOP_BROWSE_PAGE, {
        params: { appid: appId },
        responseType: 'text'
      })
      .then(({ data }) => parseWorkshopTags(data))
      .catch((error: unknown) => {
        // Retry on the next visit
        tagCache.delete(appId)
        logWarning(
          [`Unable to load Workshop categories for ${appId}`, String(error)],
          LogPrefix.Steam
        )
        return []
      })
    tagCache.set(appId, cached)
  }
  return cached
}

export async function getWorkshopDetails(
  ids: string[]
): Promise<SteamWorkshopPage> {
  const valid = ids.filter((id) => NUMERIC_ID.test(id))
  if (!valid.length) return { items: [], total: 0, nextCursor: '' }
  const result = await runAurelia<AureliaWorkshopItem[] | AureliaWorkshopItem>([
    'workshop',
    'info',
    ...valid
  ])
  const items = await toWorkshopItems(Array.isArray(result) ? result : [result])
  return { items, total: items.length, nextCursor: '' }
}

export async function getWorkshopStatus(
  appId: string
): Promise<SteamWorkshopStatusEntry[]> {
  if (!NUMERIC_ID.test(appId)) return []
  const result = await runAurelia<AureliaWorkshopStatusResponse>([
    'workshop',
    'status',
    appId
  ])
  return (result.items ?? []).map((row) => ({
    id: String(row.id),
    title: row.title,
    installed: !!row.installed,
    subscribed: !!row.subscribed,
    updateAvailable: !!row.update_available
  }))
}

/** Forwards install progress to the Workshop screen. */
function makeWorkshopProgressHandler(appId: string, itemId: string) {
  return (data: string) => {
    for (const rawLine of data.split('\n')) {
      const start = rawLine.indexOf('{')
      if (start === -1) continue
      let evt: AureliaProgressEvent
      try {
        evt = JSON.parse(rawLine.slice(start)) as AureliaProgressEvent
      } catch {
        continue
      }
      if (evt.event !== 'progress') continue
      sendFrontendMessage('steamWorkshopProgress', {
        appId,
        itemId,
        percent: typeof evt.percent === 'number' ? evt.percent : undefined
      })
    }
  }
}

const ACTION_ARGS: Record<SteamWorkshopAction, string[]> = {
  install: ['install'],
  uninstall: ['uninstall'],
  subscribe: ['subscribe', '--install'],
  unsubscribe: ['unsubscribe']
}

export async function runWorkshopAction(
  appId: string,
  itemId: string,
  action: SteamWorkshopAction
): Promise<{ status: 'done' | 'error'; error?: string }> {
  if (!NUMERIC_ID.test(itemId) || !(action in ACTION_ARGS)) {
    return { status: 'error', error: `Invalid Workshop request ${itemId}` }
  }
  const [verb, ...flags] = ACTION_ARGS[action]
  const downloads = action === 'install' || action === 'subscribe'
  try {
    await runAurelia(['workshop', verb, itemId, ...flags], {
      onOutput: downloads
        ? makeWorkshopProgressHandler(appId, itemId)
        : undefined,
      logMessagePrefix: `Workshop ${action} ${itemId}`
    })
    // Steam drops unsubscribed content too
    if (action === 'unsubscribe') {
      await runAurelia(['workshop', 'uninstall', itemId]).catch(
        (error: unknown) =>
          logWarning(
            [`Workshop uninstall skipped for ${itemId}`, describeError(error)],
            LogPrefix.Steam
          )
      )
    }
    return { status: 'done' }
  } catch (error) {
    logError(
      [`Workshop ${action} failed for ${itemId}`, describeError(error)],
      LogPrefix.Steam
    )
    return { status: 'error', error: describeError(error) }
  }
}

function assertId(id: string) {
  if (!NUMERIC_ID.test(id)) throw new Error(`Invalid Workshop id ${id}`)
}

/** App names; ids on failure. */
async function appNames(appIds: string[]): Promise<Map<string, string>> {
  const names = new Map<string, string>()
  if (!appIds.length) return names
  try {
    for (const info of await fetchAureliaInfo(appIds)) {
      if (info.name) names.set(String(info.app_id), info.name)
    }
  } catch (error) {
    logWarning(['Unable to name Workshop DLC', String(error)], LogPrefix.Steam)
  }
  return names
}

export async function getWorkshopItemPage(
  id: string
): Promise<SteamWorkshopItemPage> {
  assertId(id)
  const page = await runAurelia<AureliaWorkshopShowResponse>([
    'workshop',
    'show',
    id
  ])
  const required = page.required_items ?? []
  const [item, ...children] = await toWorkshopItems([
    page.item,
    ...required,
    ...(page.collection_items ?? [])
  ])
  const requiredItems = children.slice(0, required.length)
  const collectionItems = children.slice(required.length)
  const appIds = [
    ...new Set((page.app_relationships ?? []).map((r) => String(r.app_id)))
  ].filter((appId) => appId !== String(page.item.app_id))
  const names = await appNames(appIds)
  return {
    item,
    appId: String(page.item.app_id),
    description: page.description ?? '',
    media: (page.media ?? []).flatMap((m): SteamWorkshopMedia[] => {
      if (m.kind === 'video' && m.youtube_id) {
        return [{ kind: 'video', youtubeId: m.youtube_id }]
      }
      if (m.kind === 'image' && m.url) return [{ kind: 'image', url: m.url }]
      return []
    }),
    requiredItems,
    collectionItems,
    requiredApps: appIds.map((appId) => ({ appId, name: names.get(appId) })),
    userVote: page.user_vote ?? undefined,
    favorited: !!page.favorited,
    changes: page.changes ?? [],
    changesTotal: page.changes_total ?? 0,
    commentsTotal: page.comments_total ?? 0
  }
}

const STEAM_ID64 = /^7656\d{13}$/
const VANITY = /^[\w-]{2,64}$/

/** Public profile XML: id, name, avatar. */
async function fetchProfile(
  profile: string
): Promise<{ steamId?: string; name?: string; avatar?: string }> {
  const path = STEAM_ID64.test(profile)
    ? `profiles/${profile}`
    : `id/${encodeURIComponent(profile)}`
  const { data } = await axiosClient.get<string>(
    `https://steamcommunity.com/${path}/?xml=1`,
    { responseType: 'text', timeout: 10000 }
  )
  const field = (tag: string) =>
    new RegExp(`<${tag}>(?:<!\\[CDATA\\[)?([^<\\]]*)(?:\\]\\]>)?</${tag}>`)
      .exec(data)?.[1]
      ?.trim() || undefined
  return {
    steamId: field('steamID64'),
    name: field('steamID'),
    avatar: field('avatarMedium')
  }
}

/** Our favourites for a game. */
export async function getWorkshopFavorites(
  appId: string
): Promise<SteamWorkshopItem[]> {
  if (!NUMERIC_ID.test(appId)) throw new Error(`Invalid app id ${appId}`)
  const items = await runAurelia<AureliaWorkshopItem[]>([
    'workshop',
    'favorites',
    appId
  ])
  return toWorkshopItems(items ?? [])
}

/** One author's Workshop items for a game. */
export async function getWorkshopUserFiles(
  profile: string,
  appId: string,
  page: number,
  count: number
): Promise<SteamWorkshopUserFiles> {
  if (!NUMERIC_ID.test(appId)) throw new Error(`Invalid app id ${appId}`)
  if (!STEAM_ID64.test(profile) && !VANITY.test(profile)) {
    throw new Error(`Invalid Steam profile ${profile}`)
  }
  // Names and vanity ids are best effort
  const info = await fetchProfile(profile).catch((error) => {
    logWarning(
      [`Steam profile ${profile} lookup failed`, describeError(error)],
      LogPrefix.Steam
    )
    return {} as Awaited<ReturnType<typeof fetchProfile>>
  })
  const steamId = STEAM_ID64.test(profile) ? profile : info.steamId
  if (!steamId || !STEAM_ID64.test(steamId)) {
    throw new Error(`Could not find Steam profile ${profile}`)
  }
  const result = await runAurelia<{
    total?: number
    items?: AureliaWorkshopItem[]
  }>([
    'workshop',
    'user-files',
    steamId,
    appId,
    '--page',
    String(Math.max(1, Math.floor(page))),
    '--count',
    String(Math.min(100, Math.max(1, Math.floor(count))))
  ])
  const items = await toWorkshopItems(result.items ?? [])
  return {
    steamId,
    author: info.name ?? items[0]?.author,
    avatar: info.avatar,
    total: result.total ?? items.length,
    items
  }
}

export async function getWorkshopChanges(
  id: string,
  start: number,
  count: number
): Promise<{ changes: SteamWorkshopChange[]; total: number }> {
  assertId(id)
  const result = await runAurelia<{
    total?: number
    changes?: SteamWorkshopChange[]
  }>([
    'workshop',
    'changes',
    id,
    '--start',
    String(Math.max(0, Math.floor(start))),
    '--count',
    String(Math.min(100, Math.max(1, Math.floor(count))))
  ])
  return { changes: result.changes ?? [], total: result.total ?? 0 }
}

export async function getWorkshopComments(
  id: string,
  start: number,
  count: number
): Promise<SteamWorkshopCommentPage> {
  assertId(id)
  const result = await runAurelia<AureliaWorkshopCommentsResponse>([
    'workshop',
    'comments',
    id,
    '--start',
    String(Math.max(0, Math.floor(start))),
    '--count',
    String(Math.min(100, Math.max(1, Math.floor(count))))
  ])
  return {
    comments: (result.comments ?? []).map((c) => ({
      // u64: lossy, display only
      id: String(c.id),
      authorId: c.author_id ?? '',
      authorName: c.author_name || undefined,
      authorAvatar: c.author_avatar || undefined,
      timestamp: c.timestamp,
      text: c.text,
      upvotes: c.upvotes ?? 0
    })),
    total: result.total ?? 0,
    canPost: result.can_post ?? true
  }
}

/** Shared error shape for item actions. */
async function workshopCall(
  label: string,
  args: string[]
): Promise<{ status: 'done' | 'error'; error?: string; denied?: boolean }> {
  try {
    await runAurelia(args)
    return { status: 'done' }
  } catch (error) {
    const message = describeError(error)
    logError([`Workshop ${label} failed`, message], LogPrefix.Steam)
    // e.g. Family Sharing can't rate
    const denied = /AccessDenied/i.test(message)
    return { status: 'error', error: message, denied }
  }
}

export async function postWorkshopComment(id: string, text: string) {
  assertId(id)
  const body = text.trim()
  if (!body) return { status: 'error' as const, error: 'Empty comment' }
  return workshopCall(`comment on ${id}`, ['workshop', 'comment', id, body])
}

export async function voteWorkshopItem(id: string, up: boolean) {
  assertId(id)
  return workshopCall(`vote on ${id}`, [
    'workshop',
    'rate',
    id,
    up ? 'up' : 'down'
  ])
}

export async function setWorkshopFavorite(id: string, favorite: boolean) {
  assertId(id)
  return workshopCall(`favourite ${id}`, [
    'workshop',
    favorite ? 'favorite' : 'unfavorite',
    id
  ])
}
