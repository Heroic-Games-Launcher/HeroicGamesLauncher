import type { SettingsSearchEntry } from './types'

export const gamesSettingsSearchEntries: SettingsSearchEntry[] = [
  {
    id: 'setWineVersion',
    tab: 'games_settings',
    panel: 'wine',
    sectionKey: 'settings.section.wineVersion',
    titleKey: 'setting.wineversion',
    platforms: ['linux']
  },
  {
    id: 'setWineVersion',
    tab: 'games_settings',
    panel: 'wine',
    sectionKey: 'settings.section.wineVersion',
    titleKey: 'setting.crossover-version',
    platforms: ['darwin']
  },
  {
    id: 'selectWinePrefix',
    tab: 'games_settings',
    panel: 'wine',
    sectionKey: 'settings.section.wineVersion',
    titleKey: 'setting.wineprefix',
    platforms: ['linux', 'darwin']
  },
  {
    id: 'crossoverBottle',
    tab: 'games_settings',
    panel: 'wine',
    sectionKey: 'settings.section.wineVersion',
    titleKey: 'setting.winecrossoverbottle',
    platforms: ['darwin']
  },
  {
    id: 'autodxvk',
    tab: 'games_settings',
    panel: 'wine',
    sectionKey: 'settings.section.graphics',
    titleKey: 'setting.autodxvk',
    platforms: ['linux', 'darwin']
  },
  {
    id: 'autodxvknvapi',
    tab: 'games_settings',
    panel: 'wine',
    sectionKey: 'settings.section.graphics',
    titleKey: 'setting.autodxvknvapi',
    platforms: ['linux']
  },
  {
    id: 'autovkd3d',
    tab: 'games_settings',
    panel: 'wine',
    sectionKey: 'settings.section.graphics',
    titleKey: 'setting.autovkd3d',
    platforms: ['linux']
  },
  {
    id: 'nvapiMode',
    tab: 'games_settings',
    panel: 'wine',
    sectionKey: 'settings.section.graphics',
    titleKey: 'setting.nvapiMode.label',
    platforms: ['linux']
  },
  {
    id: 'fsr4Upgrade',
    tab: 'games_settings',
    panel: 'wine',
    sectionKey: 'settings.section.graphics',
    titleKey: 'setting.fsr4Upgrade',
    platforms: ['linux']
  },
  {
    id: 'dlssUpgrade',
    tab: 'games_settings',
    panel: 'wine',
    sectionKey: 'settings.section.graphics',
    titleKey: 'setting.dlssUpgrade',
    platforms: ['linux']
  },
  {
    id: 'useOptiScaler',
    tab: 'games_settings',
    panel: 'wine',
    sectionKey: 'settings.section.graphics',
    titleKey: 'setting.useOptiScaler',
    platforms: ['linux']
  },
  {
    id: 'hdrMode',
    tab: 'games_settings',
    panel: 'wine',
    sectionKey: 'settings.section.graphics',
    titleKey: 'setting.hdrMode.label',
    platforms: ['linux']
  },
  {
    id: 'enableDXVKFpsLimit',
    tab: 'games_settings',
    panel: 'wine',
    sectionKey: 'settings.section.graphics',
    titleKey: 'setting.dxfpslimit',
    platforms: ['darwin']
  },
  {
    id: 'fsyncToggle',
    tab: 'games_settings',
    panel: 'wine',
    sectionKey: 'settings.section.winePerformance',
    titleKey: 'setting.fsync',
    platforms: ['linux']
  },
  {
    id: 'disableNTSync',
    tab: 'games_settings',
    panel: 'wine',
    sectionKey: 'settings.section.winePerformance',
    titleKey: 'setting.disableNTSync',
    platforms: ['linux']
  },
  {
    id: 'wineWaylandToggle',
    tab: 'games_settings',
    panel: 'wine',
    sectionKey: 'settings.section.winePerformance',
    titleKey: 'setting.wineWayland',
    platforms: ['linux']
  },
  {
    id: 'WoW64Toggle',
    tab: 'games_settings',
    panel: 'wine',
    sectionKey: 'settings.section.winePerformance',
    titleKey: 'setting.WoW64',
    platforms: ['linux']
  },
  {
    id: 'msyncToggle',
    tab: 'games_settings',
    panel: 'wine',
    sectionKey: 'settings.section.winePerformance',
    titleKey: 'setting.msync',
    platforms: ['darwin']
  },
  {
    id: 'advertiseAvxForRosettaToggle',
    tab: 'games_settings',
    panel: 'wine',
    sectionKey: 'settings.section.winePerformance',
    titleKey: 'setting.advertiseAvxForRosetta',
    platforms: ['darwin']
  },
  {
    id: 'showFPS',
    tab: 'games_settings',
    panel: 'other',
    sectionKey: 'settings.section.performance',
    titleKey: 'setting.showfps',
    platforms: ['linux']
  },
  {
    id: 'showFPS',
    tab: 'games_settings',
    panel: 'other',
    sectionKey: 'settings.section.performance',
    titleKey: 'setting.showMetalOverlay',
    platforms: ['darwin']
  },
  {
    id: 'mongohud',
    tab: 'games_settings',
    panel: 'other',
    sectionKey: 'settings.section.performance',
    titleKey: 'setting.mangohud',
    platforms: ['linux']
  },
  {
    id: 'gamemode',
    tab: 'games_settings',
    panel: 'other',
    sectionKey: 'settings.section.performance',
    titleKey: 'setting.gamemode',
    platforms: ['linux']
  },
  {
    id: 'nvidiaPrime',
    tab: 'games_settings',
    panel: 'other',
    sectionKey: 'settings.section.performance',
    titleKey: 'setting.nvidiaprime.description',
    platforms: ['linux']
  },
  {
    id: 'systemLibsToggle',
    tab: 'games_settings',
    panel: 'other',
    sectionKey: 'settings.section.runtimes',
    titleKey: 'setting.preferSystemLibs',
    platforms: ['linux']
  },
  {
    id: 'steamruntime',
    tab: 'games_settings',
    panel: 'other',
    sectionKey: 'settings.section.runtimes',
    titleKey: 'setting.steamRuntime.defaultLabel',
    platforms: ['linux']
  },
  {
    id: 'verboseLogs',
    tab: 'games_settings',
    panel: 'advanced',
    sectionKey: 'settings.section.launch',
    titleKey: 'setting.verboseLogs.description',
    platforms: ['linux', 'darwin']
  },
  {
    id: 'before-launch-script-path',
    tab: 'games_settings',
    panel: 'advanced',
    sectionKey: 'setting.scripts',
    titleKey: 'setting.before-launch-script-path',
    platforms: ['linux', 'darwin']
  },
  {
    id: 'after-launch-script-path',
    tab: 'games_settings',
    panel: 'advanced',
    sectionKey: 'setting.scripts',
    titleKey: 'setting.after-launch-script-path',
    platforms: ['linux', 'darwin']
  },
  {
    tab: 'games_settings',
    panel: 'advanced',
    sectionKey: 'settings.section.environment',
    titleKey: 'options.wrapper.title',
    platforms: ['linux', 'darwin']
  },
  {
    id: 'new-env-key',
    tab: 'games_settings',
    panel: 'advanced',
    sectionKey: 'settings.section.environment',
    titleKey: 'options.advanced.title',
    platforms: ['linux', 'darwin']
  },
  {
    id: 'umuGameId',
    tab: 'games_settings',
    panel: 'advanced',
    sectionKey: 'settings.section.umu',
    titleKey: 'setting.umuGameId',
    platforms: ['linux']
  },
  {
    id: 'disableProtonFixes',
    tab: 'games_settings',
    panel: 'advanced',
    sectionKey: 'settings.section.umu',
    titleKey: 'setting.disableProtonFixes',
    platforms: ['linux']
  },
  {
    id: 'prefered-language',
    tab: 'games_settings',
    panel: 'advanced',
    sectionKey: 'settings.section.language',
    titleKey: 'setting.prefered_language',
    platforms: ['linux', 'darwin']
  },
  {
    id: 'gamescopeUpscaleToggle',
    tab: 'games_settings',
    panel: 'gamescope',
    sectionKey: 'settings.section.gamescopeUpscaling',
    titleKey: 'setting.gamescope.enableUpscaling',
    platforms: ['linux']
  },
  {
    id: 'upscaleMethod',
    tab: 'games_settings',
    panel: 'gamescope',
    sectionKey: 'settings.section.gamescopeUpscaling',
    titleKey: 'options.gamescope.upscaleMethod',
    platforms: ['linux']
  },
  {
    id: 'gameWidth',
    tab: 'games_settings',
    panel: 'gamescope',
    sectionKey: 'settings.section.gamescopeUpscaling',
    titleKey: 'options.gamescope.gameWidth',
    platforms: ['linux']
  },
  {
    id: 'gameHeight',
    tab: 'games_settings',
    panel: 'gamescope',
    sectionKey: 'settings.section.gamescopeUpscaling',
    titleKey: 'options.gamescope.gameHeight',
    platforms: ['linux']
  },
  {
    id: 'upscaleWidth',
    tab: 'games_settings',
    panel: 'gamescope',
    sectionKey: 'settings.section.gamescopeUpscaling',
    titleKey: 'options.gamescope.upscaleWidth',
    platforms: ['linux']
  },
  {
    id: 'upscaleHeight',
    tab: 'games_settings',
    panel: 'gamescope',
    sectionKey: 'settings.section.gamescopeUpscaling',
    titleKey: 'options.gamescope.upscaleHeight',
    platforms: ['linux']
  },
  {
    id: 'windowType',
    tab: 'games_settings',
    panel: 'gamescope',
    sectionKey: 'settings.section.gamescopeUpscaling',
    titleKey: 'options.gamescope.windowType',
    platforms: ['linux']
  },
  {
    id: 'gamescopeLimiterToggle',
    tab: 'games_settings',
    panel: 'gamescope',
    sectionKey: 'settings.section.gamescopeLimiter',
    titleKey: 'setting.gamescope.enableLimiter',
    platforms: ['linux']
  },
  {
    id: 'fpsLimiter',
    tab: 'games_settings',
    panel: 'gamescope',
    sectionKey: 'settings.section.gamescopeLimiter',
    titleKey: 'options.gamescope.fpsLimiter',
    platforms: ['linux']
  },
  {
    id: 'fpsLimiterNoFocus',
    tab: 'games_settings',
    panel: 'gamescope',
    sectionKey: 'settings.section.gamescopeLimiter',
    titleKey: 'options.gamescope.fpsLimiterNoFocus',
    platforms: ['linux']
  },
  {
    id: 'gamescopeForceGrabCursorToggle',
    tab: 'games_settings',
    panel: 'gamescope',
    sectionKey: 'settings.section.gamescopeDisplay',
    titleKey: 'setting.gamescope.enableForceGrabCursor',
    platforms: ['linux']
  },
  {
    id: 'gamescopeHDRToggle',
    tab: 'games_settings',
    panel: 'gamescope',
    sectionKey: 'settings.section.gamescopeDisplay',
    titleKey: 'setting.gamescope.enableHDR',
    platforms: ['linux']
  },
  {
    id: 'gamescopeAdaptiveSyncToggle',
    tab: 'games_settings',
    panel: 'gamescope',
    sectionKey: 'settings.section.gamescopeDisplay',
    titleKey: 'setting.gamescope.enableAdaptiveSync',
    platforms: ['linux']
  },
  {
    id: 'additionalOptions',
    tab: 'games_settings',
    panel: 'gamescope',
    sectionKey: 'settings.section.gamescopeAdditionalOptions',
    titleKey: 'options.gamescope.additionalOptions',
    platforms: ['linux']
  },
  {
    id: 'esyncToggle',
    tab: 'games_settings',
    panel: 'legacy',
    sectionKey: 'settings.section.legacySync',
    titleKey: 'setting.esync',
    platforms: ['linux']
  },
  {
    id: 'enableFSR',
    tab: 'games_settings',
    panel: 'legacy',
    sectionKey: 'settings.section.legacyGraphics',
    titleKey: 'setting.enableFSRHack',
    platforms: ['linux']
  },
  {
    id: 'enableDXVKFpsLimit',
    tab: 'games_settings',
    panel: 'legacy',
    sectionKey: 'settings.section.legacyGraphics',
    titleKey: 'setting.dxfpslimit',
    platforms: ['linux']
  },
  {
    id: 'eacRuntime',
    tab: 'games_settings',
    panel: 'legacy',
    sectionKey: 'settings.section.anticheat',
    titleKey: 'settings.eacRuntime.name',
    platforms: ['linux']
  },
  {
    id: 'battlEyeRuntime',
    tab: 'games_settings',
    panel: 'legacy',
    sectionKey: 'settings.section.anticheat',
    titleKey: 'settings.battlEyeRuntime.name',
    platforms: ['linux']
  }
]
