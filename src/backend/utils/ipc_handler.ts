import { clipboard } from 'electron'
import { addListener, addHandler } from 'backend/ipc'

import { callAbortController } from './aborthandler/aborthandler'
import {
  getCometVersion,
  getGogdlVersion,
  getLegendaryVersion,
  getNileVersion,
  getAureliaVersion
} from './helperBinaries'
import { hasExecutable } from './os/path'
import { formatSystemInfo, getSystemInfo } from './systeminfo'
import { isIntelMac, isLinuxArm } from 'backend/constants/environment'
import { loadProtonShortcutsEntries } from './proton_shortcuts'
import sanitizeHtml from 'sanitize-html'

addListener('abort', (event, id) => {
  callAbortController(id)
})
addHandler('getLegendaryVersion', getLegendaryVersion)
addHandler('getGogdlVersion', getGogdlVersion)
addHandler('getCometVersion', getCometVersion)
addHandler('getNileVersion', getNileVersion)
addHandler('getAureliaVersion', getAureliaVersion)
addHandler('getSystemInfo', async (e, cache) => getSystemInfo(cache))
addListener('copySystemInfoToClipboard', async () => {
  const info = await getSystemInfo()
  const formatted = await formatSystemInfo(info)
  await clipboard.writeText(formatted)
})
addHandler('hasExecutable', async (event, executable) => {
  return hasExecutable(executable)
})

addHandler('isIntelMac', () => {
  return isIntelMac
})

addHandler('isLinuxArm', () => {
  return isLinuxArm
})

addHandler('getProtonShortcuts', (e, prefix) =>
  loadProtonShortcutsEntries(prefix)
)

addHandler('sanitizeHtml', (_e, input, options) =>
  sanitizeHtml(
    input,
    options ?? {
      disallowedTagsMode: 'discard'
    }
  )
)
