import type { InstallPlatform } from 'common/types'

export interface HumbleBundleUserInfo {
  email: string
}

export type HumbleInstallPlatform = Extract<
  InstallPlatform,
  'windows' | 'osx' | 'linux'
>

export interface HumbleInstalledInfo {
  app_name: string
  machine_name: string
  install_path: string
  platform: HumbleInstallPlatform
  executable?: string
  md5: string
  version: string
  install_size: number
}
