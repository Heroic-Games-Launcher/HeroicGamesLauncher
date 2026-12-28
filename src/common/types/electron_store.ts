import Store from 'electron-store'
import { Get } from 'type-fest'

import {
  WineVersionInfo,
  InstalledInfo,
  UserInfo,
  RecentGame,
  HiddenGame,
  FavouriteGame,
  DMQueueElement,
  GOGLoginData,
  AppSettings,
  WikiInfo,
  GameInfo,
  WindowProps,
  UploadedLogData
} from 'common/types'
import { UserData } from 'common/types/gog'
import { NileUserData } from './nile'
import { ItchioUserData } from './itchio'
import { ZoomCredentials } from './zoom'
import { HeroicRollbackSnapshot } from './importExport'
import {
  SteamAccount,
  SteamCloudSyncStatus,
  SteamPendingDlcChange
} from './steam'
import {
  HumbleActionIds,
  HumbleBundleUserInfo,
  HumbleInstalledInfo
} from './humble_bundle'

export interface StoreStructure {
  configStore: {
    userHome: string
    userInfo: UserInfo
    games: {
      recent: RecentGame[]
      hidden: HiddenGame[]
      // Unhidden games hidden by default
      shown?: HiddenGame[]
      favourites: FavouriteGame[]
      customCategories: Record<string, string[]>
    }
    theme: string
    zoomPercent: number
    contentFontFamily: string
    actionsFontFamily: string
    allTilesInColor: boolean
    titlesAlwaysVisible: boolean
    disableDialogBackdropClose: boolean
    disableAnimations: boolean
    language: string
    'general-logs': {
      currentLogFile: string
      lastLogFile: string
      legendaryLogFile: string
      gogdlLogFile: string
      nileLogFile: string
    }
    'window-props': WindowProps
    settings: AppSettings
    skipVcRuntime: boolean
  }
  wineDownloaderInfoStore: {
    'wine-releases': WineVersionInfo[]
  }
  gogInstalledGamesStore: {
    installed: InstalledInfo[]
  }
  zoomInstalledGamesStore: {
    installed: InstalledInfo[]
  }
  steamInstalledGamesStore: {
    installed: InstalledInfo[]
  }
  timestampStore: {
    [K: string]: {
      firstPlayed: string
      lastPlayed: string
      totalPlayed: number
    }
  }
  fontsStore: {
    fonts: string[]
  }
  gogConfigStore: {
    userData: UserData
    credentials?: GOGLoginData
    isLoggedIn: boolean
  }
  zoomConfigStore: {
    credentials?: ZoomCredentials
    isLoggedIn: boolean
    username?: string
    // Selected Zoom download files per app, then per install platform
    installedFileIds?: Record<string, Record<string, string[]>>
  }
  humbleConfigStore: {
    userData: HumbleBundleUserInfo
    isLoggedIn: boolean
    actionIds?: HumbleActionIds
    // Legacy: installed games briefly shared this store's file
    installed?: HumbleInstalledInfo[]
  }
  humbleBundleInstalledStore: {
    installed: HumbleInstalledInfo[]
  }
  steamConfigStore: {
    isLoggedIn: boolean
    // Heroic's idle default written once
    aureliaIdleTimeoutSeeded?: boolean
    // Daemon exits with Heroic
    aureliaExitWithHeroic?: boolean
    steamId?: string
    username?: string
    accounts?: SteamAccount[]
    pendingDlc?: SteamPendingDlcChange[]
    // Per-game chosen `aurelia launch-targets` id
    steamLaunchTarget?: Record<string, string>
    // Last Cloud sync outcome per app id, so the library can show sync state
    cloudSync?: Record<string, SteamCloudSyncStatus>
    // Offline mode hid presence
    presenceRestore?: boolean
  }
  nileConfigStore: {
    userData?: NileUserData
  }
  itchioConfigStore: {
    userData?: ItchioUserData
    profileId?: number
  }
  sideloadedStore: {
    games: GameInfo[]
    // FIXME: Not sure if this is correct, seems like this key is only used once
    installed: InstalledInfo[]
  }
  downloadManager: {
    queue: DMQueueElement[]
    finished: DMQueueElement[]
  }
  gogSyncStore: {
    [appName: string]: {
      [saveName: string]: string
    }
  }
  zoomSyncStore: {
    [appName: string]: {
      [saveName: string]: string
    }
  }
  gogPrivateBranches: {
    [appName: string]: string
  }
  wikigameinfo: {
    [title: string]: WikiInfo
  }
  uploadedLogs: Record<string, UploadedLogData>
  migrationsStore: {
    appliedMigrations: string[]
  }
  importExportRollbackStore: {
    lastSnapshot?: HeroicRollbackSnapshot
  }
  gameOverridesStore: {
    overrides: Record<
      string,
      {
        title?: string
        art_cover?: string
        art_square?: string
      }
    >
  }
}

export type StoreOptions<T extends Record<string, unknown>> = Store.Options<T>
export type ValidStoreName = keyof StoreStructure

export type NestedRecord<T> = {
  [key: string]: T | NestedRecord<T> | undefined
}

// Reflects the raw shape returned by electron-store's `.store`:
// dynamic string-indexed records may be nested objects when keys contain dots (e.g. Amazon IDs)
export type StoreData<T> = T extends readonly unknown[]
  ? T
  : T extends object
    ? string extends keyof T
      ? NestedRecord<T[string & keyof T]>
      : { [K in keyof T]: StoreData<T[K]> }
    : T

// This is `T`, *except* for when `T` is `unknown`; it then is `never`
// Credits for this goes to michael#7468 on the TS Community Discord server
export type UnknownGuard<T> = unknown extends T
  ? [T] extends [null]
    ? T
    : never
  : T

export abstract class TypeCheckedStore<Name extends ValidStoreName> {
  abstract has(key: string): boolean

  abstract get<KeyType extends string>(
    key: KeyType,
    defaultValue: NonNullable<UnknownGuard<Get<StoreStructure[Name], KeyType>>>
  ): NonNullable<UnknownGuard<Get<StoreStructure[Name], KeyType>>>

  abstract get_nodefault<KeyType extends string>(
    key: KeyType
  ): UnknownGuard<Get<StoreStructure[Name], KeyType> | undefined>

  abstract set<KeyType extends string>(
    key: KeyType,
    value: UnknownGuard<Get<StoreStructure[Name], KeyType>>
  ): void

  // FIXME: This is currently not type-checked properly
  abstract delete<KeyType extends string>(key: KeyType): void

  abstract clear(): void
}
