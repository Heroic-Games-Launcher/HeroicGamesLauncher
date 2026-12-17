import { sendFrontendMessage } from 'backend/ipc'
import { logInfo, logWarning, LogPrefix } from 'backend/logger'
import type { OutputStream } from 'common/types'
import { AureliaError, runAurelia } from './aurelia'
import type { AureliaShaderEvent } from './aurelia_types'

function parseShaderEvent(line: string): AureliaShaderEvent | undefined {
  if (!line.includes('"shaders"')) return undefined
  try {
    const value = JSON.parse(line.trim()) as Partial<AureliaShaderEvent>
    return value?.event === 'shaders'
      ? (value as AureliaShaderEvent)
      : undefined
  } catch {
    return undefined
  }
}

/**
 * Follows `aurelia play --json` for shader replays.
 * Call `settle` once `play` ends.
 */
export function trackShaderReplay(appId: string): {
  onOutput: (data: string, stream?: OutputStream) => void
  settle: () => void
} {
  let pending = ''
  let active = false
  let percent: number | undefined

  const send = () =>
    sendFrontendMessage('steamShaderReplay', {
      appId,
      active,
      percent
    })

  const settle = () => {
    if (!active) return
    active = false
    send()
  }

  const handle = (event: AureliaShaderEvent) => {
    if (event.state === 'finished' || event.state === 'skipped') {
      settle()
      return
    }
    active = true
    percent = event.percent
    send()
  }

  return {
    onOutput: (data, stream = 'stderr') => {
      // Aurelia reports shaders on stderr
      if (stream !== 'stderr') return
      pending += data
      const lines = pending.split('\n')
      pending = lines.pop() ?? ''
      for (const line of lines) {
        const event = parseShaderEvent(line)
        if (event) handle(event)
      }
    },
    settle
  }
}

/** Skips a running replay; whether it worked. */
export async function skipShaderReplay(appId: string): Promise<boolean> {
  try {
    await runAurelia(['shaders', appId, '--skip'])
    logInfo(`Skipped the shader replay of ${appId}`, LogPrefix.Steam)
    return true
  } catch (error) {
    // Already over
    if (error instanceof AureliaError && error.kind === 'not_found') return true
    logWarning(
      [`Could not skip the shader replay of ${appId}`, error],
      LogPrefix.Steam
    )
    return false
  }
}
