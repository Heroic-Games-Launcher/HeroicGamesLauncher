import { advancedSearchEntries } from './advanced'
import { gamepadSearchEntries } from './gamepad'
import { gamesSettingsSearchEntries } from './gamesSettings'
import { generalSearchEntries } from './general'
import { runnersSearchEntries } from './runners'
import type {
  ResolvedSettingsSearchEntry,
  SettingsSearchEntry,
  SettingsSearchTab
} from './types'

export type { ResolvedSettingsSearchEntry, SettingsSearchTab }

const SETTINGS_SEARCH_ENTRIES: SettingsSearchEntry[] = [
  ...generalSearchEntries,
  ...gamepadSearchEntries,
  ...runnersSearchEntries,
  ...advancedSearchEntries,
  ...gamesSettingsSearchEntries
]

type Translate = (key: string) => string

const GAMES_PANEL_LABEL_KEYS: Record<string, string> = {
  wine: 'settings.section.wineVersion',
  other: 'settings.navbar.other',
  advanced: 'settings.navbar.advanced',
  saves: 'settings.navbar.sync',
  gamescope: 'settings.navbar.gamescope',
  legacy: 'settings.navbar.legacy'
}

const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()

export const resolveSettingsSearchEntries = (
  platform: NodeJS.Platform | 'unknown',
  t: Translate
): ResolvedSettingsSearchEntry[] =>
  SETTINGS_SEARCH_ENTRIES.filter(
    (entry) =>
      !entry.platforms ||
      (platform !== 'unknown' && entry.platforms.includes(platform))
  ).map((entry) => ({
    ...entry,
    title: t(entry.titleKey),
    section: t(entry.sectionKey),
    aliases:
      entry.tab === 'games_settings' && entry.panel
        ? [t(GAMES_PANEL_LABEL_KEYS[entry.panel])]
        : []
  }))

export const searchSettings = (
  entries: ResolvedSettingsSearchEntry[],
  query: string
): ResolvedSettingsSearchEntry[] => {
  const normalizedQuery = normalize(query)
  if (!normalizedQuery) return []

  const tokens = normalizedQuery.split(' ')
  const matches: Array<{
    entry: ResolvedSettingsSearchEntry
    score: number
  }> = []

  for (const entry of entries) {
    const title = normalize(entry.title)
    const aliases = entry.aliases.map(normalize)
    let score: number | null = null

    if (title === normalizedQuery) {
      score = 0
    } else if (title.startsWith(normalizedQuery)) {
      score = 1
    } else if (title.includes(normalizedQuery)) {
      score = 2
    } else if (aliases.includes(normalizedQuery)) {
      score = 2
    } else if (aliases.some((alias) => alias.includes(normalizedQuery))) {
      score = 3
    } else if (
      tokens.every(
        (token) =>
          title.includes(token) ||
          aliases.some((alias) => alias.includes(token))
      )
    ) {
      score = 4
    }

    if (score !== null) {
      matches.push({ entry, score })
    }
  }

  return matches
    .sort(
      (a, b) => a.score - b.score || a.entry.title.localeCompare(b.entry.title)
    )
    .slice(0, 12)
    .map(({ entry }) => entry)
}
