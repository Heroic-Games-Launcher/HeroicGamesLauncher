import type { ChildProcess } from 'child_process'
import { hostname } from 'os'
import { logError, logInfo, LogPrefix, logWarning } from 'backend/logger'
import { clearCache } from 'backend/utils'
import { sendFrontendMessage } from 'backend/ipc'
import { callAbortController } from 'backend/utils/aborthandler/aborthandler'
import { SteamAccount, SteamLoginData } from 'common/types/steam'
import {
  runAurelia,
  runAureliaCommand,
  parseAureliaJson,
  makeAureliaQrHandler,
  makeAureliaLoginHandler,
  AureliaError,
  hasAureliaSession
} from './aurelia'
import type { AureliaAccount } from './aurelia_types'
import { configStore } from './electronStores'
import { notifyRecentGamesChanged } from 'backend/recent_games/recent_games'

const QR_LOGIN_ABORT_ID = 'steam-qr-login'
const LOGIN_ABORT_ID = 'steam-login'

// Steam's device list shows this
const deviceNameArgs = () => ['--device-name', `Heroic on ${hostname()}`]

function isCancellationError(message: string): boolean {
  return /\b(cancelled|canceled|FileNotFound|Expired)\b/i.test(message)
}

/** How long a QR `cancel` may take. */
const QR_CANCEL_GRACE_MS = 3_000

/** Frontend error code for a QR outcome. */
function qrErrorCode(error: AureliaError): string | undefined {
  switch (error.kind) {
    case 'cancelled':
    case 'input_closed':
      return 'cancelled'
    case 'login_denied':
      return 'denied'
    case 'login_expired':
    case 'timeout':
      return 'expired'
    case 'offline':
    case 'network_timeout':
      return 'offline'
    default:
      return undefined
  }
}

export class SteamUser {
  /**
   * login process
   */
  private static loginProcess: ChildProcess | null = null

  /** Running QR login, for `cancel`. */
  private static qrProcess: ChildProcess | null = null

  /**
   * Signs in with a username and password {@link submitGuardCode}
   */
  static async login(
    credentials: SteamLoginData
  ): Promise<{ status: 'done' | 'error'; error?: string }> {
    logInfo('Logging in to Steam through Aurelia', LogPrefix.Steam)

    const { username, password } = credentials
    if (!username || !password) {
      return {
        status: 'error',
        error: 'A username and password are required'
      }
    }

    const onLoginEvent = makeAureliaLoginHandler((event) => {
      if (event.event === 'awaiting_confirmation') {
        sendFrontendMessage('steamLoginStatus', {
          state: 'awaiting_confirmation',
          message: event.message
        })
      } else if (event.event === 'guard_required') {
        sendFrontendMessage('steamGuardRequired', event.type ?? 'device')
      }
    })

    this.loginProcess = null
    try {
      const res = await runAureliaCommand(
        [
          'login',
          '-u',
          username,
          '-p',
          password,
          ...deviceNameArgs(),
          '--json'
        ],
        {
          abortId: LOGIN_ABORT_ID,
          onOutput: (data, child) => {
            this.loginProcess = child
            onLoginEvent(data)
          }
        }
      )
      const result = parseAureliaJson<{
        logged_in?: boolean
        account?: string
      }>(res)
      if (!result.logged_in) {
        logError('Steam login did not succeed', LogPrefix.Steam)
        return { status: 'error', error: 'Login was not successful' }
      }
      logInfo('Steam login successful', LogPrefix.Steam)
      configStore.set('isLoggedIn', true)
      return { status: 'done' }
    } catch (error) {
      if (error instanceof AureliaError && error.aborted) {
        logInfo('Steam login cancelled', LogPrefix.Steam)
        return { status: 'error', error: 'cancelled' }
      }
      const message =
        error instanceof AureliaError ? error.message : String(error)
      if (isCancellationError(message)) {
        logInfo('Steam login cancelled', LogPrefix.Steam)
        return { status: 'error', error: 'cancelled' }
      }
      logError(['Steam login failed', message], LogPrefix.Steam)
      return { status: 'error', error: message }
    } finally {
      this.loginProcess = null
    }
  }

  /**
   * Feeds a Steam Guard code to the login
   */
  static submitGuardCode(code: string): void {
    const child = this.loginProcess
    if (!child?.stdin?.writable) {
      logWarning(
        'No pending Steam login to receive the Steam Guard code',
        LogPrefix.Steam
      )
      return
    }
    child.stdin.write(`${code.trim()}\n`)
  }

  static cancelLogin(): void {
    callAbortController(LOGIN_ABORT_ID)
  }

  static async loginQr(): Promise<{
    status: 'done' | 'error'
    error?: string
  }> {
    logInfo('Logging in to Steam through Aurelia (QR code)', LogPrefix.Steam)

    const onQr = makeAureliaQrHandler(
      (url) => sendFrontendMessage('steamQrChallenge', url),
      () => sendFrontendMessage('steamQrScanned')
    )
    this.qrProcess = null
    try {
      const res = await runAureliaCommand(
        ['login', '--qr', ...deviceNameArgs(), '--json'],
        {
          abortId: QR_LOGIN_ABORT_ID,
          onOutput: (data, child) => {
            this.qrProcess = child
            onQr(data)
          }
        }
      )
      // Last line: `result` (v0.1.41+) or `logged_in`.
      const result = parseAureliaJson<{
        logged_in?: boolean
        account?: string
        event?: string
        ok?: boolean
      }>(res)
      const approved =
        result.event === 'result' ? result.ok === true : result.logged_in
      if (!approved) {
        logError('Steam QR login did not succeed', LogPrefix.Steam)
        return { status: 'error', error: 'Login was not successful' }
      }
      logInfo('Steam QR login successful', LogPrefix.Steam)
      configStore.set('isLoggedIn', true)
      return { status: 'done' }
    } catch (error) {
      if (error instanceof AureliaError && error.aborted) {
        logInfo('Steam QR login cancelled', LogPrefix.Steam)
        return { status: 'error', error: 'cancelled' }
      }
      // Typed outcome from v0.1.41 on.
      const code =
        error instanceof AureliaError ? qrErrorCode(error) : undefined
      if (code) {
        logInfo(`Steam QR login ended: ${code}`, LogPrefix.Steam)
        return { status: 'error', error: code }
      }
      const message =
        error instanceof AureliaError ? error.message : String(error)
      if (isCancellationError(message)) {
        logInfo('Steam QR login cancelled', LogPrefix.Steam)
        return { status: 'error', error: 'cancelled' }
      }
      logError(['Steam QR login failed', message], LogPrefix.Steam)
      return { status: 'error', error: message }
    } finally {
      this.qrProcess = null
    }
  }

  static cancelQrLogin(): void {
    const child = this.qrProcess
    if (!child?.stdin?.writable) {
      callAbortController(QR_LOGIN_ABORT_ID)
      return
    }
    // Lets Aurelia drop Steam's auth session.
    child.stdin.write('cancel\n')
    setTimeout(() => {
      // Older Aurelia ignores `cancel`.
      if (this.qrProcess === child) callAbortController(QR_LOGIN_ABORT_ID)
    }, QR_CANCEL_GRACE_MS)
  }

  private static async getAccount(): Promise<AureliaAccount | undefined> {
    // No session: don't start Aurelia
    if (!hasAureliaSession()) return undefined
    try {
      return await runAurelia<AureliaAccount>(['account'])
    } catch {
      // `account` needs a live client session
      try {
        const health = await runAurelia<{
          logged_in?: boolean
          account?: string | null
          steam_id?: string | number | null
        }>(['login', '--health'])
        if (health.account) {
          return {
            steam_id: health.steam_id ?? '',
            account_name: health.account
          }
        }
      } catch {
        // No session information at all.
      }
      return undefined
    }
  }

  public static async getUserDetails(): Promise<
    { username: string } | undefined
  > {
    const account = await this.getAccount()
    if (!account) {
      logWarning('User is not logged in', LogPrefix.Steam)
      configStore.delete('isLoggedIn')
      configStore.delete('username')
      return
    }
    // Prefer the public persona
    const username = account.persona_name || account.account_name
    configStore.set('isLoggedIn', true)
    configStore.set('username', username)
    return { username }
  }

  public static async getAccounts(): Promise<SteamAccount[]> {
    const account = await this.getAccount()
    if (!account) {
      configStore.delete('isLoggedIn')
      configStore.delete('username')
      return []
    }
    const username = account.persona_name || account.account_name
    // Heals sessions predating the flag
    configStore.set('isLoggedIn', true)
    configStore.set('username', username)
    return [{ steamId: String(account.steam_id), username }]
  }

  // Aurelia is single-session, so the specific account id is irrelevant.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  public static async logoutAccount(steamId: string): Promise<void> {
    await this.logout()
  }

  public static async logout(): Promise<void> {
    try {
      await runAurelia(['logout'])
    } catch (error) {
      logWarning(
        [
          'Steam logout failed',
          error instanceof AureliaError ? error.message : String(error)
        ],
        LogPrefix.Steam
      )
    }
    clearCache('steam')
    configStore.delete('isLoggedIn')
    configStore.delete('username')
    await notifyRecentGamesChanged()
    logInfo('Logging user out from Steam', LogPrefix.Steam)
  }

  public static async isLoggedIn(): Promise<boolean> {
    return (await this.getAccount()) !== undefined
  }
}
