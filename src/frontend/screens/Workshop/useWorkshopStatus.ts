import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import type {
  SteamWorkshopAction,
  SteamWorkshopItem,
  SteamWorkshopStatusEntry
} from 'common/types/steam'

export interface WorkshopBusyState {
  action: SteamWorkshopAction
  percent?: number
}

// Survives page switches mid-install
let busy = new Map<string, WorkshopBusyState>()
const listeners = new Set<() => void>()
let progressUnsubscribe: (() => void) | undefined

function setBusy(next: Map<string, WorkshopBusyState>) {
  busy = next
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  progressUnsubscribe ??= window.api.handleSteamWorkshopProgress(
    (_e, progress) => {
      const current = busy.get(progress.itemId)
      if (!current) return
      setBusy(
        new Map(busy).set(progress.itemId, {
          ...current,
          percent: progress.percent
        })
      )
    }
  )
  return () => {
    listeners.delete(listener)
    if (!listeners.size) {
      progressUnsubscribe?.()
      progressUnsubscribe = undefined
    }
  }
}

const getBusy = () => busy

/** Install state and actions for one game. */
export default function useWorkshopStatus(appId: string) {
  const [status, setStatus] = useState<Map<string, SteamWorkshopStatusEntry>>(
    new Map()
  )
  const busyItems = useSyncExternalStore(subscribe, getBusy)

  const refreshStatus = useCallback(async () => {
    if (!appId) return []
    try {
      const rows = await window.api.getSteamWorkshopStatus(appId)
      setStatus(new Map(rows.map((row) => [row.id, row])))
      return rows
    } catch (err) {
      window.api.logError(`Workshop status failed: ${String(err)}`)
      return []
    }
  }, [appId])

  useEffect(() => {
    void refreshStatus()
  }, [refreshStatus])

  /** Resolves to an error message, or null. */
  const runAction = useCallback(
    async (
      item: SteamWorkshopItem,
      action: SteamWorkshopAction
    ): Promise<string | null> => {
      setBusy(new Map(busy).set(item.id, { action }))
      const result = await window.api.runSteamWorkshopAction(
        appId,
        item.id,
        action
      )
      const next = new Map(busy)
      next.delete(item.id)
      setBusy(next)
      await refreshStatus()
      return result.status === 'error' ? (result.error ?? '') : null
    },
    [appId, refreshStatus]
  )

  return { status, busy: busyItems, refreshStatus, runAction }
}
