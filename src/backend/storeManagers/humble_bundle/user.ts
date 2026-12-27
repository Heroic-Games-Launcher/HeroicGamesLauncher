import { HumbleBundleUserInfo } from 'common/types/humble_bundle'
import { session } from 'electron'
import { configStore } from './electronStores'
import { clearCache } from 'backend/utils'
import { LogPrefix, logWarning } from 'backend/logger'

const AUTH_URL = 'https://auth.humblebundle.com'

interface WhoamiResponse {
  active?: boolean
  identity?: { traits?: { email?: string } }
}

interface LogoutFlow {
  logout_url?: string
}

function humbleSession() {
  return session.fromPartition('persist:humble-bundle')
}

export class HumbleBundleUser {
  static async logout(): Promise<void> {
    const ses = humbleSession()
    try {
      // Revoke the session server-side
      const flow = await ses.fetch(`${AUTH_URL}/self-service/logout/browser`, {
        headers: { Accept: 'application/json' },
        credentials: 'include'
      })
      if (flow.ok) {
        const { logout_url } = (await flow.json()) as LogoutFlow
        if (logout_url) {
          await ses.fetch(logout_url, {
            credentials: 'include',
            redirect: 'manual'
          })
        }
      }
    } catch (error) {
      logWarning(
        ['Humble server-side logout failed:', error],
        LogPrefix.HumbleBundle
      )
    }

    configStore.delete('userData')
    configStore.set('isLoggedIn', false)
    await ses.clearStorageData()
    await ses.clearCache()
    await ses.clearAuthCache()
    await ses.clearHostResolverCache()
    clearCache('humble-bundle')
  }

  static async login(): Promise<{
    status: 'done' | 'error'
    data?: HumbleBundleUserInfo
  }> {
    const email = await this.getSessionEmail()
    if (!email) {
      configStore.set('isLoggedIn', false)
      configStore.delete('userData')
      return { status: 'error', data: undefined }
    }

    const userData = { email }
    await this.persistSessionCookies()
    configStore.set('userData', userData)
    configStore.set('isLoggedIn', true)
    return { status: 'done', data: userData }
  }

  // Kratos issues `ory_session_*` as a session cookie, so Electron drops it
  // when the app closes. Give it an expiry so the login survives restarts.
  private static async persistSessionCookies(): Promise<void> {
    const ses = humbleSession()
    const cookies = await ses.cookies.get({
      domain: 'humblebundle.com'
    })
    const expires = Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60

    for (const cookie of cookies) {
      if (
        !cookie.session ||
        !cookie.domain ||
        !cookie.name.startsWith('ory_session')
      ) {
        continue
      }
      const host = cookie.domain.replace(/^\./, '')
      try {
        await ses.cookies.set({
          url: `https://${host}${cookie.path || '/'}`,
          name: cookie.name,
          value: cookie.value,
          domain: cookie.domain,
          path: cookie.path,
          secure: cookie.secure,
          httpOnly: cookie.httpOnly,
          sameSite: cookie.sameSite,
          expirationDate: expires
        })
      } catch (error) {
        logWarning(
          ['Could not persist the Humble session cookie:', error],
          LogPrefix.HumbleBundle
        )
      }
    }
  }

  public static async isLoggedIn(): Promise<boolean> {
    return !!(await this.getSessionEmail())
  }

  public static async getUserInfo(): Promise<HumbleBundleUserInfo | undefined> {
    const result = await this.login()
    if (result.status == 'done') {
      return result.data
    }
    return undefined
  }

  // Email of the active session
  private static async getSessionEmail(): Promise<string | undefined> {
    try {
      const response = await humbleSession().fetch(
        `${AUTH_URL}/sessions/whoami`,
        {
          headers: { Accept: 'application/json' },
          credentials: 'include'
        }
      )
      if (!response.ok) {
        return undefined
      }
      const whoami = (await response.json()) as WhoamiResponse
      if (whoami.active === false) {
        return undefined
      }
      return whoami.identity?.traits?.email || undefined
    } catch (error) {
      logWarning(
        ['Could not check Humble session:', error],
        LogPrefix.HumbleBundle
      )
      return undefined
    }
  }
}
