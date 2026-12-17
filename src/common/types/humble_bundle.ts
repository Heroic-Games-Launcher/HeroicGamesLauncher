import type { InstallPlatform } from 'common/types'

export interface HumbleBundleUserInfo {
  email: string
}

export type HumbleInstallPlatform = Extract<
  InstallPlatform,
  'windows' | 'osx' | 'linux'
>

export interface HumbleDownloadFile {
  name: string
  fileSize: number
  md5?: string
  url: {
    web: string
    bittorrent?: string
  }
}

export interface HumbleDownloadVariant {
  id: string
  key: string
  platform: string
  downloadStruct: HumbleDownloadFile[]
}

export interface HumbleLibraryItem {
  // Entitlement id used by the detail page and the signed-url action
  id: string
  // Stable product id used as app_name
  contentId: string
  title: string
  subTitle?: string
  type: string
  deliveryMethods: string[]
  downloads: HumbleDownloadVariant[]
}

export interface HumbleInstalledInfo {
  app_name: string
  item_id: string
  install_path: string
  platform: HumbleInstallPlatform
  executable?: string
  md5: string
  version: string
  install_size: number
}

export interface HumbleActionIds {
  filterActionId?: string
  filterFetchedAt?: number
  signedActionId?: string
  signedFetchedAt?: number
}
