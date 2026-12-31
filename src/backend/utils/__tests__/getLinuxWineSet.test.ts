import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'graceful-fs'
import { homedir, tmpdir } from 'os'
import { join } from 'path'
import { getLinuxWineSet } from '../compatibility_layers'
import { getSteamLibraries } from 'backend/utils'

let mockHome = ''
let mockToolsPath = ''
let mockLegacyToolsPath = ''
let mockConfigPath = ''
let mockShowValveProton = false

jest.mock('backend/constants/paths', () => ({
  get toolsPath() {
    return mockToolsPath || '/nonexistent/tools'
  },
  get legacyToolsPath() {
    return mockLegacyToolsPath || '/nonexistent/legacy-tools'
  },
  get userHome() {
    return mockHome || '/nonexistent/home'
  },
  get configPath() {
    return mockConfigPath || '/nonexistent/config.json'
  },
  defaultUmuPath: '/nonexistent/umu_run.py'
}))

jest.mock('backend/config', () => ({
  GlobalConfig: {
    get: () => ({
      getSettings: () => ({ showValveProton: mockShowValveProton })
    })
  }
}))

jest.mock('backend/utils', () => ({
  getSteamLibraries: jest.fn(),
  execAsync: jest.fn()
}))

jest.mock('os', () => {
  const actual = jest.requireActual<typeof import('os')>('os')
  return {
    ...actual,
    homedir: jest.fn(() => '')
  }
})

jest.mock('child_process', () => ({
  execSync: jest.fn(() => {
    throw new Error('no system wine')
  })
}))

jest.mock('backend/logger', () => ({
  logError: jest.fn(),
  logDebug: jest.fn(),
  logInfo: jest.fn(),
  logWarning: jest.fn(),
  LogPrefix: {}
}))

function createProton(root: string, version: string) {
  const dir = join(root, version)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'proton'), '#!/bin/sh\n')
  return dir
}

describe('getLinuxWineSet', () => {
  let root: string

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'heroic-wine-set-'))
    mockHome = join(root, 'home')
    jest.mocked(homedir).mockReturnValue(mockHome)
    mockToolsPath = join(root, 'heroic', 'tools')
    mockLegacyToolsPath = join(root, 'legacy', 'tools')
    mockConfigPath = join(root, 'heroic', 'config.json')
    mockShowValveProton = false
    mkdirSync(join(mockHome, '.local', 'share'), { recursive: true })
    mkdirSync(join(mockToolsPath, 'proton'), { recursive: true })
    mkdirSync(join(mockToolsPath, 'wine'), { recursive: true })
  })

  afterEach(() => {
    rmSync(root, { recursive: true, force: true })
  })

  it('lists a version found through symlinked Steam roots only once', async () => {
    const lib = join(root, 'steam-lib')
    const realCompat = join(lib, 'compatibilitytools.d')
    const version = 'GE-Proton11-19-x86_64'
    createProton(realCompat, version)

    const aliasLib = join(root, 'steam-lib-alias')
    mkdirSync(join(aliasLib, 'root'), { recursive: true })
    symlinkSync(
      realCompat,
      join(aliasLib, 'root', 'compatibilitytools.d'),
      'dir'
    )

    jest.mocked(getSteamLibraries).mockResolvedValue([lib, aliasLib])

    const wines = [...(await getLinuxWineSet())]

    expect(wines).toHaveLength(1)
    expect(wines[0]).toMatchObject({
      name: version,
      type: 'proton',
      bin: join(realCompat, version, 'proton')
    })
  })

  it('lists a Heroic Proton symlinked into a Steam compat dir only once', async () => {
    const lib = join(root, 'steam-lib')
    const steamCompat = join(lib, 'compatibilitytools.d')
    mkdirSync(steamCompat, { recursive: true })
    const version = 'GE-Proton11-19-x86_64'
    const realDir = createProton(steamCompat, version)
    symlinkSync(realDir, join(mockToolsPath, 'proton', version), 'dir')

    jest.mocked(getSteamLibraries).mockResolvedValue([lib])

    const wines = [...(await getLinuxWineSet())]

    expect(wines).toHaveLength(1)
    expect(wines[0]).toEqual({
      name: version,
      type: 'proton',
      bin: join(mockToolsPath, 'proton', version, 'proton')
    })
  })

  it('lists every distinct version exactly once', async () => {
    const lib = join(root, 'steam-lib')
    const steamCompat = join(lib, 'compatibilitytools.d')
    const heroicVersion = 'GE-Proton11-18-x86_64'
    const steamVersion = 'GE-Proton11-19-x86_64'
    createProton(join(mockToolsPath, 'proton'), heroicVersion)
    createProton(steamCompat, steamVersion)
    jest.mocked(getSteamLibraries).mockResolvedValue([lib])

    const names = [...(await getLinuxWineSet())].map((wine) => wine.name)

    expect(names.filter((name) => name === heroicVersion)).toHaveLength(1)
    expect(names.filter((name) => name === steamVersion)).toHaveLength(1)
  })

  it('keeps distinct installations that share a folder name', async () => {
    const lib = join(root, 'steam-lib')
    const steamCompat = join(lib, 'compatibilitytools.d')
    const version = 'GE-Proton11-19-x86_64'
    createProton(join(mockToolsPath, 'proton'), version)
    createProton(steamCompat, version)
    jest.mocked(getSteamLibraries).mockResolvedValue([lib])

    const wines = [...(await getLinuxWineSet())]

    expect(wines).toHaveLength(2)
    expect(new Set(wines.map((wine) => wine.bin)).size).toBe(2)
  })

  it('prefers XDG Proton over legacy copies but keeps legacy-only versions', async () => {
    const current = createProton(join(mockToolsPath, 'proton'), 'GE')
    const legacy = join(mockLegacyToolsPath, 'proton')
    createProton(legacy, 'GE')
    const older = createProton(legacy, 'GE-Old')
    jest.mocked(getSteamLibraries).mockResolvedValue([])

    const wines = [...(await getLinuxWineSet())]

    expect(wines.map((wine) => wine.bin)).toEqual([
      join(current, 'proton'),
      join(older, 'proton')
    ])
  })

  it('handles Wine entries whose binary does not exist yet', async () => {
    mkdirSync(join(mockToolsPath, 'wine', 'Wine-Empty'))
    jest.mocked(getSteamLibraries).mockResolvedValue([])

    const wines = [...(await getLinuxWineSet())]

    expect(wines).toHaveLength(1)
    expect(wines[0]).toMatchObject({
      name: 'Wine-Empty',
      type: 'wine',
      bin: join(mockToolsPath, 'wine', 'Wine-Empty', 'bin', 'wine')
    })
  })
})
