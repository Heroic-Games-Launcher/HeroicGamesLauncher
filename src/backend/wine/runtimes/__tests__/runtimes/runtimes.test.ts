import { mkdirSync, rmSync, writeFileSync } from 'graceful-fs'
import { join } from 'path'
import { axiosClient } from 'backend/utils'
import { runtimePath } from 'backend/constants/paths'
import { isInstalled } from '../../runtimes'

jest.mock('backend/logger')

const umuPath = join(runtimePath, 'umu')
const versionPath = join(umuPath, 'current_version')

function writeInstalledRuntime(version: string) {
  mkdirSync(umuPath, { recursive: true })
  writeFileSync(versionPath, version)
}

afterEach(() => {
  jest.restoreAllMocks()
  rmSync(umuPath, { recursive: true, force: true })
})

describe('isInstalled', () => {
  it('returns false when the runtime list cannot be fetched offline', async () => {
    writeInstalledRuntime('2024-01-01')
    jest.spyOn(axiosClient, 'get').mockRejectedValue(new Error('offline'))

    await expect(isInstalled('umu')).resolves.toBe(false)
  })

  it('returns true when the local version matches the online runtime list', async () => {
    writeInstalledRuntime('2024-01-01')
    jest.spyOn(axiosClient, 'get').mockResolvedValue({
      status: 200,
      data: [
        {
          name: 'umu',
          created_at: '2024-01-01',
          url: 'https://example.com/umu.tar.xz'
        }
      ]
    })

    await expect(isInstalled('umu')).resolves.toBe(true)
  })

  it('returns false when the local version is outdated', async () => {
    writeInstalledRuntime('2023-01-01')
    jest.spyOn(axiosClient, 'get').mockResolvedValue({
      status: 200,
      data: [
        {
          name: 'umu',
          created_at: '2024-01-01',
          url: 'https://example.com/umu.tar.xz'
        }
      ]
    })

    await expect(isInstalled('umu')).resolves.toBe(false)
  })

  it('keeps treating a runtime missing from the online list as installed', async () => {
    writeInstalledRuntime('2024-01-01')
    jest.spyOn(axiosClient, 'get').mockResolvedValue({
      status: 200,
      data: []
    })

    await expect(isInstalled('umu')).resolves.toBe(true)
  })
})
