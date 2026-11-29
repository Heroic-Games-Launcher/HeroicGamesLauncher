import type LogWriter from 'backend/logger/log_writer'
import { sendGameStatusUpdate } from 'backend/utils'
import type { AureliaLinuxRuntimeEvent } from './aurelia_types'

/** Parse one output line as a runtime event. */
export function parseLinuxRuntimeEvent(
  line: string
): AureliaLinuxRuntimeEvent | undefined {
  if (!line.includes('"linux_runtime"')) return undefined
  try {
    const value = JSON.parse(line.trim()) as Partial<AureliaLinuxRuntimeEvent>
    if (value?.event !== 'linux_runtime' || typeof value.name !== 'string') {
      return undefined
    }
    return value as AureliaLinuxRuntimeEvent
  } catch {
    return undefined
  }
}

/**
 * Follows `aurelia play --json` output for Steam Linux Runtime events:
 * logs the runtime in use and shows a runtime download as a pre-launch step.
 */
export function linuxRuntimeOutputHandler(
  appName: string,
  logWriter: LogWriter
): (output: string) => void {
  let pending = ''
  const show = (context?: string) =>
    sendGameStatusUpdate({
      appName,
      runner: 'steam',
      status: context === undefined ? 'playing' : 'redist',
      context
    })

  const handle = (event: AureliaLinuxRuntimeEvent) => {
    switch (event.state) {
      case 'applied':
        void logWriter.logInfo(`Running in ${event.name}`)
        break
      case 'installing':
        void logWriter.logInfo(`Installing ${event.name}`)
        show(event.name)
        break
      case 'progress':
        show(
          event.percent === undefined
            ? event.name
            : `${event.name} · ${Math.round(event.percent)}%`
        )
        break
      case 'installed':
        void logWriter.logInfo(`Installed ${event.name}`)
        show()
        break
      case 'install_failed':
        void logWriter.logWarning(
          `Could not install ${event.name}: ${event.error ?? 'unknown error'}`
        )
        show()
        break
    }
  }

  return (output: string) => {
    pending += output
    const lines = pending.split('\n')
    pending = lines.pop() ?? ''
    for (const line of lines) {
      const event = parseLinuxRuntimeEvent(line)
      if (event) handle(event)
    }
  }
}
