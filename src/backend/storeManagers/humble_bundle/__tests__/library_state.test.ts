jest.mock('backend/logger', () => ({
  LogPrefix: { HumbleBundle: 'HumbleBundle' },
  logError: jest.fn(),
  logInfo: jest.fn(),
  logWarning: jest.fn()
}))
jest.mock('backend/ipc', () => ({ sendFrontendMessage: jest.fn() }))
jest.mock('backend/utils', () => ({ getFileSize: jest.fn(() => '0 MiB') }))
jest.mock('../api', () => ({
  fetchItemDownloads: jest.fn(),
  fetchLibraryItems: jest.fn()
}))
jest.mock('../electronStores', () => ({
  configStore: { get: jest.fn(), get_nodefault: jest.fn(), set: jest.fn() },
  gridImageCache: { get: jest.fn() },
  installedStore: { get: jest.fn(), set: jest.fn() },
  itemsCache: { get: jest.fn() },
  libraryStore: { set: jest.fn() }
}))

import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync
} from 'graceful-fs'
import { tmpdir } from 'os'
import { dirname, join } from 'path'
import {
  changeInstallPath,
  getInstalled,
  persistInstalled
} from '../library_state'

const ELF = Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0, 0, 0, 0])

function writeFile(path: string, contents: Buffer | string, mode = 0o644) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, contents)
  chmodSync(path, mode)
}

function seedInstalled(installPath: string, executable: string) {
  persistInstalled({
    app_name: '140',
    item_id: 'item',
    install_path: installPath,
    platform: 'linux',
    executable,
    md5: 'abc',
    version: 'abc',
    install_size: 1
  })
}

describe('humble move', () => {
  let root: string
  let oldInstall: string
  let newInstall: string

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'heroic-humble-move-'))
    oldInstall = join(root, 'old', '140')
    newInstall = join(root, 'new', '140')
  })

  afterEach(() => {
    rmSync(root, { recursive: true, force: true })
  })

  test('re-detects the launcher after moving the install folder', () => {
    const oldLauncher = join(oldInstall, 'linux', '140Linux_Data', 'level5')
    seedInstalled(oldInstall, oldLauncher)

    writeFile(join(newInstall, 'linux', '140Linux.x86_64'), ELF, 0o644)
    writeFile(
      join(newInstall, 'linux', '140Linux_Data', 'level5'),
      Buffer.alloc(600_000),
      0o755
    )

    changeInstallPath('140', newInstall)

    expect(getInstalled('140')?.install_path).toBe(newInstall)
    expect(getInstalled('140')?.executable).toBe(
      join(newInstall, 'linux', '140Linux.x86_64')
    )
  })

  test('keeps the relative launcher when detection cannot find one', () => {
    const oldLauncher = join(oldInstall, 'custom-launcher')
    seedInstalled(oldInstall, oldLauncher)
    writeFile(join(newInstall, 'custom-launcher'), 'not a launcher')

    changeInstallPath('140', newInstall)

    expect(getInstalled('140')?.executable).toBe(
      join(newInstall, 'custom-launcher')
    )
  })
})
