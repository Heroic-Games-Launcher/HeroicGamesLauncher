import {
  AureliaError,
  aureliaPinsPlatform,
  makeAureliaPlatformInstallHandler,
  parseAureliaJson
} from '../aurelia'
import { callRunner } from 'backend/launcher'
import { getAureliaBin } from 'backend/utils'
import type { ExecResult } from 'common/types'

jest.mock('backend/launcher', () => ({ callRunner: jest.fn() }))
jest.mock('child_process', () => ({
  spawn: jest.fn(() => ({ on: jest.fn(), unref: jest.fn() }))
}))
jest.mock('backend/utils', () => ({
  getAureliaBin: jest.fn(() => ({ dir: '', bin: 'aurelia' })),
  getFileSize: jest.fn(),
  formatTime: jest.fn(),
  sendProgressUpdate: jest.fn()
}))
jest.mock('backend/logger', () => ({
  logError: jest.fn(),
  logInfo: jest.fn(),
  logWarning: jest.fn(),
  LogPrefix: { Steam: 'Steam' }
}))
jest.mock('backend/constants/paths', () => ({ appFolder: '/tmp/heroic' }))
// Idle default already written
jest.mock('../electronStores', () => ({
  configStore: {
    // Seeded; owner link off
    get: (key: string, fallback: unknown) =>
      key === 'aureliaIdleTimeoutSeeded'
        ? true
        : key === 'aureliaExitWithHeroic'
          ? false
          : fallback,
    set: () => undefined
  }
}))

function exec(stdout: string, stderr = ''): ExecResult {
  return { stdout, stderr }
}

function parseError(res: ExecResult): AureliaError {
  try {
    parseAureliaJson(res)
  } catch (error) {
    if (error instanceof AureliaError) return error
    throw error
  }
  throw new Error('expected an AureliaError')
}

// Lines captured from aurelia v0.1.41.
describe('parseAureliaJson', () => {
  it('keeps the type and hint of a failed QR result', () => {
    const error = parseError(
      exec(
        '{"error":"QR login failed: QR sign-in was declined or cancelled by Steam","event":"result","hint":"the sign-in was declined; run `aurelia login` again","ok":false,"schema":1,"type":"login_denied"}'
      )
    )
    expect(error.kind).toBe('login_denied')
    expect(error.hint).toContain('declined')
    expect(error.aborted).toBe(false)
  })

  it('types a paused install as cancelled', () => {
    const error = parseError(
      exec(
        '{"error":"install of app 1145360 paused; continue with `aurelia install resume 1145360`","type":"cancelled"}'
      )
    )
    expect(error.kind).toBe('cancelled')
  })

  it('types a full disk', () => {
    const error = parseError(
      exec(
        '{"error":"not enough space on /games: needs 13 GiB but only 2 GiB free","hint":"free space on the target drive or pick another `--library`","type":"disk_full"}'
      )
    )
    expect(error.kind).toBe('disk_full')
    expect(error.hint).toContain('free space')
  })

  it('returns the approved QR result line, the last value', () => {
    const result = parseAureliaJson<{ event?: string; ok?: boolean }>(
      exec(
        '{"account":"me","logged_in":true},{"account":"me","event":"result","ok":true,"schema":1,"steam_id":1,"type":"approved"}'
      )
    )
    expect(result).toMatchObject({ event: 'result', ok: true })
  })

  it('leaves untyped errors without a kind', () => {
    const error = parseError(exec('{"error":"something odd"}'))
    expect(error.kind).toBeUndefined()
    expect(error.hint).toBeUndefined()
  })

  it('reports an aborted command', () => {
    const error = parseError({ stdout: '', stderr: '', abort: true })
    expect(error.aborted).toBe(true)
  })
})

describe('makeAureliaPlatformInstallHandler', () => {
  it('reports platform installs and ignores other output', () => {
    const events: unknown[] = []
    const handler = makeAureliaPlatformInstallHandler((event) =>
      events.push(event)
    )
    handler(
      [
        '{"event":"message","message":"installing"}',
        '{"event":"platform_install","state":"started","app_id":427520,"platform":"linux"}',
        '{"event":"progress","percent":50}',
        'not json',
        '{"event":"platform_install","state":"finished","app_id":427520,"platform":"linux"}',
        '{"event":"platform_install","state":"odd","platform":"linux"}'
      ].join('\n')
    )
    expect(events).toEqual([
      { state: 'started', platform: 'linux' },
      { state: 'finished', platform: 'linux' }
    ])
  })
})

describe('aureliaPinsPlatform', () => {
  const run = callRunner as jest.MockedFunction<typeof callRunner>

  it('asks again after a failed read, then caches', async () => {
    jest.mocked(getAureliaBin).mockReturnValue({ dir: '', bin: 'aurelia' })
    run.mockResolvedValueOnce(exec('', 'daemon not ready'))
    expect(await aureliaPinsPlatform()).toBe(false)

    run.mockResolvedValueOnce(exec('{"features":["play.pinned_platform"]}'))
    expect(await aureliaPinsPlatform()).toBe(true)
    expect(await aureliaPinsPlatform()).toBe(true)
    expect(run).toHaveBeenCalledTimes(2)
  })
})
