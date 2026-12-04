import type { SteamCloudSyncStatus } from 'common/types/steam'

type Callback = (status: SteamCloudSyncStatus) => void

const subscribers = new Map<string, Set<Callback>>()
let removeIpcListener: (() => void) | null = null

// One shared IPC listener for cards
export function subscribeCloudSyncStatus(
  appId: string,
  callback: Callback
): () => void {
  let forApp = subscribers.get(appId)
  if (!forApp) {
    forApp = new Set()
    subscribers.set(appId, forApp)
  }
  forApp.add(callback)

  removeIpcListener ??= window.api.handleSteamCloudSyncStatusChanged(
    (_e, incoming) => {
      subscribers.get(incoming.appId)?.forEach((cb) => cb(incoming))
    }
  )

  return () => {
    forApp.delete(callback)
    if (forApp.size === 0) subscribers.delete(appId)
    if (subscribers.size === 0 && removeIpcListener) {
      removeIpcListener()
      removeIpcListener = null
    }
  }
}
