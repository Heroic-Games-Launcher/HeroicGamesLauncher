import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

jest.mock('electron-store')

const testOnLinux = process.platform === 'linux' ? test : test.skip

testOnLinux(
  'store migrations and backup paths agree on data, state and config',
  async () => {
    const root = mkdtempSync(join(tmpdir(), 'heroic-store-paths-'))
    const legacy = join(root, 'legacy')
    const data = join(root, 'data')
    const state = join(root, 'state')
    const appFolder = join(root, 'config')
    jest.doMock('backend/constants/paths', () => ({
      legacyUserDataPath: legacy,
      heroicDataPath: data,
      heroicStatePath: state,
      appFolder,
      toolsPath: join(data, 'tools')
    }))

    try {
      mkdirSync(join(legacy, 'gog_store'), { recursive: true })
      writeFileSync(join(legacy, 'gog_store', 'config.json'), '{"profile":1}')
      writeFileSync(join(legacy, 'gog_store', 'installed.json'), '{"game":1}')
      const { TypeCheckedStoreBackend } = await import('../electron_store')
      new TypeCheckedStoreBackend('gogConfigStore', { cwd: 'gog_store' })
      new TypeCheckedStoreBackend('gogInstalledGamesStore', {
        cwd: 'gog_store',
        name: 'installed'
      })
      const gog = await import('../storeManagers/gog/constants')
      expect(gog.gogConfigPath).toBe(join(data, 'gog_store', 'config.json'))
      expect(gog.gogInstalledConfigPath).toBe(
        join(state, 'gog_store', 'installed.json')
      )
      expect(readFileSync(gog.gogConfigPath, 'utf8')).toBe('{"profile":1}')
      expect(readFileSync(gog.gogInstalledConfigPath, 'utf8')).toBe(
        '{"game":1}'
      )
      const { zoomConfigPath, tokenPath } =
        await import('../storeManagers/zoom/constants')
      expect(zoomConfigPath).toBe(join(data, 'zoom_store', 'config.json'))
      expect(tokenPath).toBe(join(data, 'zoom_store', '.zoom.token'))
      const { itchioStoreConfigPath } =
        await import('../storeManagers/itchio/constants')
      expect(itchioStoreConfigPath).toBe(
        join(appFolder, 'itchio_store', 'config.json')
      )
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  }
)
