import { existsSync } from 'graceful-fs'
import { join, resolve } from 'path'

import {
  SIDELOAD_PRESETS,
  getSideloadPreset,
  getSideloadPresetAppName,
  getSideloadPresetPlatform
} from 'common/sideload_presets'
import {
  getPresetCandidatePaths,
  getPresetSearchRoots
} from 'backend/storeManagers/sideload/preset_paths'

const publicPresetsFolder = resolve(__dirname, '../../..', 'public', 'presets')

function normalize(path: string) {
  return path.replaceAll('\\', '/')
}

describe('sideload preset catalog', () => {
  it('has unique ids', () => {
    const ids = SIDELOAD_PRESETS.map((preset) => preset.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('ships the bundled artwork for every preset', () => {
    for (const preset of SIDELOAD_PRESETS) {
      expect(existsSync(join(publicPresetsFolder, preset.artwork.square))).toBe(
        true
      )
      expect(existsSync(join(publicPresetsFolder, preset.artwork.hero))).toBe(
        true
      )
    }
  })

  it('only points launcher installers to HTTPS and executable files', () => {
    for (const preset of SIDELOAD_PRESETS) {
      if (!preset.launcher) {
        continue
      }
      expect(preset.launcher.installer.url).toMatch(/^https:\/\//)
      expect(preset.launcher.installer.fileName).toMatch(/\.exe$/)
      expect(preset.launcher.exeCandidates.length).toBeGreaterThan(0)
    }
  })

  it('only gives web presets a browser URL', () => {
    for (const preset of SIDELOAD_PRESETS) {
      if (preset.kind === 'web') {
        expect(preset.web?.url).toMatch(/^https:\/\//)
        expect(preset.launcher).toBeUndefined()
      } else {
        expect(preset.launcher).toBeDefined()
        expect(preset.web).toBeUndefined()
      }
    }
  })

  it('only advertises silent installs where the vendor supports them', () => {
    const ea = getSideloadPreset('ea-app')
    const ubisoft = getSideloadPreset('ubisoft-connect')
    const battlenet = getSideloadPreset('battlenet')

    expect(ea?.launcher?.installer.silentArgs).toEqual(['/S'])
    expect(ubisoft?.launcher?.installer.silentArgs).toEqual(['/S'])
    expect(battlenet?.launcher?.installer.silentArgs).toBeUndefined()
    expect(battlenet?.launcher?.installer.env?.WINE_SIMULATE_WRITECOPY).toBe(
      '1'
    )
  })

  it('uses stable app names and the right install platform', () => {
    const battlenet = getSideloadPreset('battlenet')
    const xbox = getSideloadPreset('xbox-cloud')

    expect(battlenet).toBeDefined()
    expect(xbox).toBeDefined()
    expect(getSideloadPresetAppName(battlenet!)).toBe('preset-battlenet')
    expect(getSideloadPresetPlatform(battlenet!)).toBe('Windows')
    expect(getSideloadPresetPlatform(xbox!)).toBe('Browser')
  })
})

describe('getPresetCandidatePaths', () => {
  it('checks both plain Wine and Proton prefix layouts', () => {
    const preset = getSideloadPreset('battlenet')!
    const candidates = getPresetCandidatePaths(preset, {
      isWindows: false,
      winePrefix: '/prefixes/battlenet'
    })

    expect(candidates.map(normalize)).toContain(
      '/prefixes/battlenet/drive_c/Program Files (x86)/Battle.net/Battle.net Launcher.exe'
    )
    expect(candidates.map(normalize)).toContain(
      '/prefixes/battlenet/pfx/drive_c/Program Files (x86)/Battle.net/Battle.net.exe'
    )
  })

  it('resolves Windows Program Files folders', () => {
    const preset = getSideloadPreset('ea-app')!
    const candidates = getPresetCandidatePaths(preset, {
      isWindows: true,
      programFiles: 'C:\\Program Files',
      programFilesX86: 'C:\\Program Files (x86)'
    })

    expect(candidates.map(normalize)).toContain(
      'C:/Program Files/Electronic Arts/EA Desktop/EA Desktop/EALauncher.exe'
    )
  })

  it('returns no executable candidates for web presets', () => {
    const preset = getSideloadPreset('xbox-cloud')!
    expect(
      getPresetCandidatePaths(preset, {
        isWindows: false,
        winePrefix: '/prefixes/xbox'
      })
    ).toEqual([])
  })

  it('resolves versioned install roots for the EA app', () => {
    const preset = getSideloadPreset('ea-app')!
    const roots = getPresetSearchRoots(preset, {
      isWindows: false,
      winePrefix: '/prefixes/ea'
    })

    expect(roots.map(normalize)).toEqual([
      '/prefixes/ea/pfx/drive_c/Program Files/Electronic Arts/EA Desktop',
      '/prefixes/ea/drive_c/Program Files/Electronic Arts/EA Desktop'
    ])
  })

  it('returns no candidates without a prefix', () => {
    const preset = getSideloadPreset('ubisoft-connect')!
    expect(
      getPresetCandidatePaths(preset, { isWindows: false, winePrefix: '' })
    ).toEqual([])
  })
})
