import {
  lstatSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

describe('XdgPathsMigration', () => {
  let root: string
  let appFolder: string
  let dataPath: string
  let cachePath: string
  let iconsPath: string
  let legacyToolsPath: string
  let toolsPath: string

  beforeEach(() => {
    jest.resetModules()
    root = mkdtempSync(join(tmpdir(), 'heroic-xdg-migration-'))
    appFolder = join(root, 'config', 'heroic')
    dataPath = join(root, 'data', 'heroic')
    cachePath = join(root, 'cache', 'heroic')
    iconsPath = join(cachePath, 'icons')
    legacyToolsPath = join(appFolder, 'tools')
    toolsPath = join(dataPath, 'tools')

    jest.doMock('electron', () => ({
      app: { getPath: () => root }
    }))
    jest.doMock('backend/constants/environment', () => ({ isLinux: true }))
    jest.doMock('backend/constants/paths', () => ({
      appFolder,
      legacyUserDataPath: join(root, 'legacy'),
      heroicCachePath: cachePath,
      heroicDataPath: dataPath,
      heroicIconFolder: iconsPath,
      legacyToolsPath,
      toolsPath,
      userHome: join(root, 'home')
    }))
    jest.doMock('backend/logger', () => ({
      logWarning: jest.fn()
    }))
  })

  afterEach(() => {
    jest.resetModules()
    jest.clearAllMocks()
    rmSync(root, { recursive: true, force: true })
  })

  test('takes store credentials from Electron userData and preserves existing destinations', async () => {
    const legacy = join(root, 'legacy')
    mkdirSync(join(legacy, 'gog_store'), { recursive: true })
    mkdirSync(join(legacy, 'zoom_store'), { recursive: true })
    writeFileSync(join(legacy, 'gog_store', 'auth.json'), 'gog')
    writeFileSync(join(legacy, 'zoom_store', '.zoom.token'), 'zoom')

    const { XdgPathsMigration } = await import('../xdg')
    await new XdgPathsMigration().run()
    expect(readFileSync(join(dataPath, 'gog_store', 'auth.json'), 'utf8')).toBe(
      'gog'
    )
    expect(
      readFileSync(join(dataPath, 'zoom_store', '.zoom.token'), 'utf8')
    ).toBe('zoom')

    writeFileSync(join(legacy, 'gog_store', 'auth.json'), 'older')
    await new XdgPathsMigration().run()
    expect(readFileSync(join(dataPath, 'gog_store', 'auth.json'), 'utf8')).toBe(
      'gog'
    )
  })

  test('keeps old shortcut paths working after moving icons to cache', async () => {
    const legacyIcons = join(appFolder, 'icons')
    const icon = join(legacyIcons, 'foo.jpg')
    mkdirSync(legacyIcons, { recursive: true })
    writeFileSync(icon, 'image')

    const { XdgPathsMigration } = await import('../xdg')
    const migration = new XdgPathsMigration()
    expect(await migration.run()).toBe(true)
    expect(lstatSync(legacyIcons).isSymbolicLink()).toBe(true)
    expect(readFileSync(join(iconsPath, 'foo.jpg'), 'utf8')).toBe('image')

    writeFileSync(join(iconsPath, 'foo.jpg'), 'updated')
    await migration.run()
    expect(readFileSync(icon, 'utf8')).toBe('updated')
  })

  test('preserves a user-managed icon symlink', async () => {
    const custom = join(root, 'custom')
    mkdirSync(custom)
    mkdirSync(appFolder, { recursive: true })
    symlinkSync(custom, join(appFolder, 'icons'), 'dir')

    const { XdgPathsMigration } = await import('../xdg')
    await new XdgPathsMigration().run()

    expect(readlinkSync(join(appFolder, 'icons'))).toBe(custom)
  })

  test('keeps the tools compatibility symlink for stored absolute paths', async () => {
    mkdirSync(join(legacyToolsPath, 'wine', 'test'), { recursive: true })
    writeFileSync(join(legacyToolsPath, 'wine', 'test', 'wine'), 'binary')

    const { XdgPathsMigration } = await import('../xdg')
    await new XdgPathsMigration().run()

    expect(lstatSync(legacyToolsPath).isSymbolicLink()).toBe(true)
    expect(readFileSync(join(toolsPath, 'wine', 'test', 'wine'), 'utf8')).toBe(
      'binary'
    )
  })

  test('migrates tools when their new destination already exists but is empty', async () => {
    mkdirSync(join(legacyToolsPath, 'proton', 'GE'), { recursive: true })
    writeFileSync(join(legacyToolsPath, 'proton', 'GE', 'proton'), 'binary')
    mkdirSync(toolsPath, { recursive: true })

    const { XdgPathsMigration } = await import('../xdg')
    await new XdgPathsMigration().run()

    expect(lstatSync(legacyToolsPath).isSymbolicLink()).toBe(true)
    expect(
      readFileSync(join(toolsPath, 'proton', 'GE', 'proton'), 'utf8')
    ).toBe('binary')
  })

  test('keeps both independently populated tool directories without merging', async () => {
    mkdirSync(join(legacyToolsPath, 'wine'), { recursive: true })
    mkdirSync(join(toolsPath, 'proton'), { recursive: true })
    writeFileSync(join(legacyToolsPath, 'wine', 'old'), 'old')
    writeFileSync(join(toolsPath, 'proton', 'new'), 'new')

    const { XdgPathsMigration } = await import('../xdg')
    await new XdgPathsMigration().run()

    expect(lstatSync(legacyToolsPath).isSymbolicLink()).toBe(false)
    expect(readFileSync(join(legacyToolsPath, 'wine', 'old'), 'utf8')).toBe(
      'old'
    )
    expect(readFileSync(join(toolsPath, 'proton', 'new'), 'utf8')).toBe('new')
  })

  test('preserves Heroic Legendary data even if global migration runs first', async () => {
    const heroicLegendary = join(appFolder, 'legendaryConfig', 'legendary')
    const globalLegendary = join(root, 'legendary')
    mkdirSync(heroicLegendary, { recursive: true })
    mkdirSync(globalLegendary, { recursive: true })
    writeFileSync(join(heroicLegendary, 'installed.json'), 'heroic-games')
    writeFileSync(join(globalLegendary, 'installed.json'), 'global-games')

    const legendary = await import('../legendary')
    const { XdgPathsMigration } = await import('../xdg')
    await new legendary.LegendaryGlobalConfigFolderMigration().run()
    await new XdgPathsMigration().run()

    const legendaryDir = join(dataPath, 'legendaryConfig', 'legendary')
    const installed = join(legendaryDir, 'installed.json')
    expect(readFileSync(installed, 'utf8')).toBe('heroic-games')
  })

  test('moves legacy tools past empty Wine and Proton destination scaffolds', async () => {
    mkdirSync(join(legacyToolsPath, 'proton', 'GE'), { recursive: true })
    writeFileSync(join(legacyToolsPath, 'proton', 'GE', 'proton'), 'binary')
    mkdirSync(join(toolsPath, 'wine'), { recursive: true })
    mkdirSync(join(toolsPath, 'proton'), { recursive: true })

    const { XdgPathsMigration } = await import('../xdg')
    await new XdgPathsMigration().run()

    expect(lstatSync(legacyToolsPath).isSymbolicLink()).toBe(true)
    expect(
      readFileSync(join(toolsPath, 'proton', 'GE', 'proton'), 'utf8')
    ).toBe('binary')
  })

  test('does not merge independently populated icon directories', async () => {
    const legacyIcons = join(appFolder, 'icons')
    mkdirSync(legacyIcons, { recursive: true })
    mkdirSync(iconsPath, { recursive: true })
    writeFileSync(join(legacyIcons, 'old.jpg'), 'old')
    writeFileSync(join(iconsPath, 'new.jpg'), 'new')

    const { XdgPathsMigration } = await import('../xdg')
    await new XdgPathsMigration().run()

    expect(readFileSync(join(legacyIcons, 'old.jpg'), 'utf8')).toBe('old')
    expect(readFileSync(join(iconsPath, 'new.jpg'), 'utf8')).toBe('new')
  })
})
