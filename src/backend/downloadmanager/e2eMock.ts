import { addTestOnlyListener, sendFrontendMessage } from 'backend/ipc'
import { TypeCheckedStoreBackend } from 'backend/electron_store'
import type { DMQueueElement } from 'common/types'
import { getQueueInformation, holdQueueForTests } from './downloadqueue'

const downloadManager = new TypeCheckedStoreBackend('downloadManager', {
  cwd: 'store',
  name: 'download-manager'
})

// Queue elements for the Downloads screen tests, without running a download.
addTestOnlyListener('setDMQueueStub', (elements: DMQueueElement[]) => {
  holdQueueForTests(true)
  downloadManager.set('queue', elements)
  const queue = getQueueInformation()
  sendFrontendMessage('changedDMQueueInformation', queue.elements, queue.state)
})

addTestOnlyListener('resetDMQueueStub', () => {
  holdQueueForTests(false)
  downloadManager.set('queue', [])
  sendFrontendMessage('changedDMQueueInformation', [], 'idle')
})
