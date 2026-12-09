import { GameStatus } from 'common/types'
import { backendEvents } from './backend_events'
import { getMainWindow } from './main_window'

const handleProgressUpdate = ({ progress }: GameStatus) => {
  if (progress?.percent) {
    getMainWindow()?.setProgressBar(progress.percent / 100)
  }
}

backendEvents.on('gameStatusUpdate', ({ appName, status, context }) => {
  if (status === 'done') {
    getMainWindow()?.setProgressBar(-1) // reset progress bar
    // stop listening for progress updates
    backendEvents.off(`progressUpdate-${appName}`, handleProgressUpdate)
  } else if (status !== 'queued') {
    // ignore 'queued' events as download may be in progress
    // replace the listener: each install starts a new one
    backendEvents.off(`progressUpdate-${appName}`, handleProgressUpdate)
    if (context === 'paused') {
      getMainWindow()?.setProgressBar(-1) // paused: nothing is downloading
      return
    }
    getMainWindow()?.setProgressBar(2) // indeterminate
    backendEvents.on(`progressUpdate-${appName}`, handleProgressUpdate)
  }
})
