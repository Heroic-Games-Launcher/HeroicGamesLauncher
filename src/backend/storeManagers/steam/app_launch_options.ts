import { runAurelia } from './aurelia'
import type {
  AureliaLaunchOption,
  AureliaLaunchOptionsResponse
} from './aurelia_types'

/** Covers one game page load. */
const REUSE_MS = 30_000

const requests = new Map<string, Promise<AureliaLaunchOption[]>>()

/** Every platform's launch options, shared between callers. */
export function fetchAppLaunchOptions(
  appId: string
): Promise<AureliaLaunchOption[]> {
  const shared = requests.get(appId)
  if (shared) return shared

  const request = runAurelia<AureliaLaunchOptionsResponse>([
    'launch-options',
    appId
  ]).then((response) => response.launch_options ?? [])
  requests.set(appId, request)

  const forget = () => requests.delete(appId)
  request.then((options) => {
    // Steam sometimes sends nothing; retry
    if (!options.length) forget()
    else setTimeout(forget, REUSE_MS).unref?.()
  }, forget)
  return request
}
