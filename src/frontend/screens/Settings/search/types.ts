export type SettingsSearchTab =
  | 'general'
  | 'gamepad'
  | 'runners'
  | 'advanced'
  | 'games_settings'

type GamesSettingsPanel =
  | 'wine'
  | 'other'
  | 'advanced'
  | 'saves'
  | 'gamescope'
  | 'legacy'

export interface SettingsSearchEntry {
  /** The control's htmlId, used to scroll to and focus it. */
  id?: string
  tab: SettingsSearchTab
  /** SettingsCard title key, shown as the result context. */
  sectionKey: string
  /** Setting title key. Only this text is searched. */
  titleKey: string
  /** Hide entries that do not exist on the current platform. */
  platforms?: NodeJS.Platform[]
  /** Inner GamesSettings tab to open before scrolling. */
  panel?: GamesSettingsPanel
}

export interface ResolvedSettingsSearchEntry extends SettingsSearchEntry {
  title: string
  section: string
  /** Extra terms that should find this entry, such as its tab or panel name. */
  aliases: string[]
}
