import { GameSettings } from 'common/types'
import { setupProtonSettingsEnvVars } from '../launcher'

jest.mock('backend/constants/environment', () => ({
  ...jest.requireActual<typeof import('backend/constants/environment')>(
    'backend/constants/environment'
  ),
  isLinux: true,
  isMac: false,
  isWindows: false
}))
jest.mock('../logger', () => ({
  ...jest.requireActual<typeof import('../logger')>('../logger'),
  logInfo: jest.fn(),
  logError: jest.fn(),
  logWarning: jest.fn()
}))

const base = {
  wineVersion: { bin: '/usr/bin/wine', name: 'Wine', type: 'wine' },
  winePrefix: '/prefixes/game',
  enviromentOptions: [],
  enableEsync: true,
  enableFsync: true
} as unknown as GameSettings

describe('setupProtonSettingsEnvVars', () => {
  it('drops prefix and identity variables', () => {
    const env = setupProtonSettingsEnvVars({
      ...base,
      eacRuntime: true,
      battlEyeRuntime: true
    })
    for (const key of [
      'WINEPREFIX',
      'STEAM_COMPAT_DATA_PATH',
      'STEAM_COMPAT_CLIENT_INSTALL_PATH',
      'PROTONPATH',
      'STEAM_COMPAT_APP_ID',
      'SteamAppId',
      'SteamGameId',
      'PROTON_LOG_DIR',
      'PROTON_EAC_RUNTIME',
      'PROTON_BATTLEYE_RUNTIME'
    ]) {
      expect(env).not.toHaveProperty(key)
    }
  })

  it('maps settings to Proton variables without a Proton pick', () => {
    const env = setupProtonSettingsEnvVars({
      ...base,
      showFps: true,
      enableDXVKFpsLimit: true,
      DXVKFpsCap: '60',
      enableEsync: false,
      enableFsync: false,
      enableWineWayland: true,
      enableWoW64: true,
      hdrMode: 'force',
      nvapiMode: 'off'
    })
    expect(env).toMatchObject({
      DXVK_HUD: 'fps',
      DXVK_FRAME_RATE: '60',
      PROTON_NO_ESYNC: '1',
      PROTON_NO_FSYNC: '1',
      PROTON_ENABLE_WAYLAND: '1',
      PROTON_USE_WOW64: '1',
      PROTON_FORCE_HDR: '1',
      PROTON_DISABLE_NVAPI: '1'
    })
    expect(env).not.toHaveProperty('WINEESYNC')
    expect(env).not.toHaveProperty('WINEARCH')
    expect(env).not.toHaveProperty('WINEDLLOVERRIDES')
  })

  it('uses the chosen Proton build for fork checks', () => {
    const env = setupProtonSettingsEnvVars({
      ...base,
      wineVersion: {
        bin: '/p/proton-cachyos/proton',
        name: 'Proton-CachyOS 10',
        type: 'proton'
      },
      disableNTSync: true,
      fsr4Upgrade: true
    })
    expect(env.PROTON_USE_NTSYNC).toBe('0')
    expect(env.PROTON_FSR4_UPGRADE).toBe('1')
  })
})
