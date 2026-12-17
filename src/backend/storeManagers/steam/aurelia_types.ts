import type {
  SteamLinuxRuntimeChoice,
  SteamUpdateStaging
} from 'common/types/steam'

// Data shapes

/** One `{event:"progress"}` line emitted by install/update/verify/move. */
export interface AureliaProgressEvent {
  event?: string
  state?: string
  bytes_downloaded?: number
  /** Part of `bytes_downloaded` reused from disk. */
  reused_bytes?: number
  total_bytes?: number
  percent?: number
  speed_bps?: number
  eta_seconds?: number | null
  file?: string
}

/** One `aurelia install list --json` row. */
export interface AureliaInstallListEntry {
  app_id: number
  name?: string
  /** `running`, `paused`, `aborted`, `interrupted`. */
  state?: string
  downloaded_bytes?: number
  total_bytes?: number
  percent?: number
  status?: string
  /** Backlog only: `windows`, `linux` or `macos`. */
  platform?: string
  /** Backlog only: library root. */
  library?: string
  error_type?: string | null
}

/** Artwork URLs baked into Aurelia's responses (see `aurelia list`/`info`). */
interface AureliaAssets {
  header?: string
  capsule?: string
  hero?: string
  background?: string
  logo?: string
}

export interface AureliaLibraryGame {
  app_id: number
  name: string
  playtime_forever_minutes?: number
  is_installed: boolean
  install_path?: string | null
  update_available?: boolean
  update_queued?: boolean
  active_branch?: string
  is_owned?: boolean
  is_family_shared?: boolean
  online_required?: boolean | null
  assets?: AureliaAssets
  store_url?: string
  platform?: string
  // Installed bytes, Aurelia 0.3+
  size_on_disk?: number | null
  // Store type, or "Removed"/"Delisted"
  type?: string | null
  // PICS type, `list --license` only
  pics_type?: string | null
}

interface AureliaDlcEntry {
  app_id: number
  name?: string | null
  owned?: boolean | null
  installed?: boolean | null
  disabled?: boolean | null
  image_url?: string
  image_fallback_url?: string
  store_url?: string
}

export interface AureliaDlcResponse {
  app_id: number
  dlc: AureliaDlcEntry[]
}

export interface AureliaInfoResponse {
  app_id: number
  name?: string
  type?: string
  is_free?: boolean
  description?: string
  full_description?: string
  developers?: string[]
  publishers?: string[]
  release_date?: string | null
  coming_soon?: boolean
  price?: string | null
  platforms?: string[]
  reviews?: string
  store_url?: string
  assets?: AureliaAssets
  extended?: {
    categories?: string[]
    genres?: string[]
    tags?: string[]
    metacritic?: number | null
    website?: string | null
    drm_notice?: string | null
    requirements?: {
      minimum?: string[]
      recommended?: string[]
    }
  }
}

export interface AureliaDryRunResponse {
  app_id: number
  platform?: string
  download_size: number
  disk_size: number
  depot_count?: number
  // Steam language names, Aurelia 0.3.1+
  languages?: string[]
  default_language?: string | null
  installed_language?: string | null
  // Base game only, newer Aurelia
  base?: AureliaInstallSize
  dlcs?: AureliaDryRunDlc[]
}

interface AureliaInstallSize {
  download_size: number
  disk_size: number
}

/** A DLC with its own depots. */
interface AureliaDryRunDlc extends AureliaInstallSize {
  app_id: number
  name?: string | null
  // null when Steam didn't answer
  owned?: boolean | null
  selected?: boolean
}

export interface AureliaConfigShowResponse {
  steam_library_path: string
}

/** Result of `aurelia config daemon-idle-timeout --json`. */
export interface AureliaDaemonIdleTimeoutResponse {
  daemon_idle_timeout_mins: number
}

/** Result of `aurelia config download-limit --json`. */
export interface AureliaDownloadLimitResponse {
  download_limit_kbit: number
}

/** Result of `aurelia config cloud-sync --json`. */
export interface AureliaCloudSyncConfigResponse {
  enable_cloud_sync: boolean
  /** Per-game overrides by app id. */
  game_overrides?: Record<string, boolean>
}

/** Result of `aurelia libraries --json`. */
export interface AureliaLibrariesResponse {
  libraries: Array<{ path: string; free_bytes: number | null }>
}

/** Result of `aurelia steam-wine status --json`. */
export interface AureliaSteamRuntimeStatus {
  root_dir: string
  wine_prefix: string
  layout_kind: string
  steam_exe: string | null
  steam_exe_present: boolean
  logged_in: boolean
  saved_login?: boolean
  running: boolean
  steam_wine_runner: string | null
  steam_wine_runner_configured: boolean
  supported: boolean
}

export interface AureliaLaunchOption {
  id: string | number
  description?: string
  executable?: string
  arguments?: string
  working_dir?: string
  oslist?: string
  osarch?: string
  type?: string
}

export interface AureliaLaunchOptionsResponse {
  app_id: number
  launch_options: AureliaLaunchOption[]
}

/** Result of `aurelia capabilities --json`. */
export interface AureliaFeaturesResponse {
  features?: string[]
}

/** Result of `aurelia config linux-runtime --json`. */
export interface AureliaLinuxRuntimeResponse {
  linux_runtime?: boolean
}

/** Result of `aurelia config linux-runtime-auto-install --json`. */
export interface AureliaLinuxRuntimeAutoInstallResponse {
  linux_runtime_auto_install?: boolean
}

/** Runtime fields of `aurelia config game <app> --json`. */
export interface AureliaGameLinuxRuntimeResponse {
  linux_runtime?: SteamLinuxRuntimeChoice
  linux_runtime_effective?: string
}

/** `linux_runtime` line from `aurelia play --json`. */
export type AureliaLinuxRuntimeEvent =
  | {
      event: 'linux_runtime'
      state:
        | 'installing'
        | 'progress'
        | 'installed'
        | 'install_failed'
        | 'applied'
      runtime: string
      name: string
      percent?: number
      error?: string
    }
  | {
      event: 'linux_runtime'
      // Launch skips the container
      state: 'host'
      reason: string
      message: string
    }

/** `shaders` line from `aurelia play --json`. */
export interface AureliaShaderEvent {
  event: 'shaders'
  state: 'started' | 'processing' | 'finished' | 'skipped'
  percent?: number
}

/** Result of `aurelia config update-staging --json`. */
export interface AureliaUpdateStagingResponse {
  update_staging: SteamUpdateStaging
}

/** Result of `aurelia capabilities <command> --json`. */
export interface AureliaCapabilitiesResponse {
  flags?: Array<{ long: string }>
  // Behaviours, listed by the root command only
  features?: string[]
}

/** One entry from `aurelia launch-targets <id> --json`. */
export interface AureliaLaunchTarget {
  id: string
  platform: 'linux' | 'macos' | 'windows'
  steam_mode: 'wine' | 'host' | 'none'
  // `aurelia play` flags selecting it
  flags: string[]
  available: boolean
  missing: 'build' | 'steam-wine' | 'steam-sign-in' | 'host-steam' | null
  default: boolean
}

export interface AureliaLaunchTargetsResponse {
  app_id: number
  targets: AureliaLaunchTarget[]
}

/** One entry from `aurelia achievements <id> --json`. */
interface AureliaAchievement {
  achievement_id: string
  achievement_key: string
  name: string
  description: string
  visible?: boolean
  image_url_unlocked?: string
  image_url_locked?: string
  rarity?: number
  unlocked?: boolean
  unlock_time?: number | null
  date_unlocked?: string | null
}

export interface AureliaAchievementsResponse {
  app_id: number
  unlocked?: number
  total?: number
  achievements: AureliaAchievement[]
}

/** One save that diverged between Steam Cloud and disk (`cloud sync` JSON). */
export interface AureliaCloudConflict {
  filename: string
  local_path: string
  local_hash: string
  local_size: number
  local_timestamp: number
  cloud_hash: string
  cloud_size: number
  cloud_timestamp: number
}

/** Cloud file with no local path. */
interface AureliaCloudSkip {
  filename: string
  /** The root token that failed. */
  root_token?: string | null
  reason: string
}

/** A cloud file whose transfer failed. */
interface AureliaCloudFailure {
  filename: string
  direction: 'up' | 'down'
  error: string
}

/** Result of `aurelia cloud sync <id> --json`. */
export interface AureliaCloudSyncResponse {
  app_id: number
  direction: 'up' | 'down' | 'both'
  remote_root?: string
  /** Not `ok` means files are missing. */
  status: 'ok' | 'conflicts' | 'failed' | 'incomplete'
  downloaded?: string[]
  uploaded?: string[]
  conflicts?: AureliaCloudConflict[]
  skipped?: AureliaCloudSkip[]
  /** Distinct unresolvable root tokens. */
  skipped_root_tokens?: string[]
  failed?: AureliaCloudFailure[]
  /** Prefix the saves were synced into. */
  wine_prefix?: string
}

export interface AureliaAccount {
  // FIXME: Aurelia prints the 64-bit SteamID as a JSON number;
  steam_id: string | number
  account_name: string
  /** Public persona **/
  persona_name?: string | null
  country?: string
  email?: string
  email_validated?: boolean
}

/** Final line of `aurelia move --json`. */
export interface AureliaMoveResult {
  status: 'moved'
  library: string
  /** Where the Proton prefix lives after the move, if the game has one. */
  prefix_path?: string | null
  /** Notes the user should see, e.g. a destination without symlink support. */
  warnings?: string[]
}
