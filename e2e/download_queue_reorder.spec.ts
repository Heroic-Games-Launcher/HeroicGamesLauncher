import { readFileSync } from 'fs'
import { join } from 'path'
import { expect, test } from '@playwright/test'
import type { DMQueueElement, GameInfo, Runner } from '../src/common/types'
import { electronTest } from './helpers'

function element(
  appName: string,
  title: string,
  runner: Runner = 'sideload'
): DMQueueElement {
  return {
    type: 'install',
    params: {
      appName,
      runner,
      path: join('/games', appName),
      platformToInstall: 'linux',
      gameInfo: {
        app_name: appName,
        title,
        runner,
        art_cover: '',
        art_square: '',
        is_installed: false,
        canRunOffline: false,
        install: { is_dlc: false }
      } as GameInfo
    },
    addToQueueTime: Date.now(),
    startTime: 0,
    endTime: 0
  } as DMQueueElement
}

function readQueueAppNames(userData: string) {
  const store = JSON.parse(
    readFileSync(join(userData, 'store', 'download-manager.json'), 'utf-8')
  ) as { queue: DMQueueElement[] }
  return store.queue.map((item) => item.params.appName)
}

electronTest('reorders the download queue', async (app, page) => {
  const userData = await app.evaluate(({ app }) => app.getPath('userData'))
  const queuedAppNames = () => readQueueAppNames(userData)

  await test.step('seeds a queue and opens the Downloads screen', async () => {
    await app.evaluate(
      ({ ipcMain }, elements) => {
        ipcMain.emit('setDMQueueStub', elements)
      },
      [
        element('current-game', 'Current Game'),
        element('alpha', 'Alpha'),
        element('beta', 'Beta'),
        element('gamma', 'Gamma')
      ]
    )

    await page
      .locator('.Sidebar')
      .locator('.Sidebar__item', { hasText: 'Downloads' })
      .click()

    const rows = page.locator('.DownloadItem--row')
    await expect(rows).toHaveCount(3)
    await expect(rows.nth(0)).toContainText('Alpha')
    await expect(rows.nth(1)).toContainText('Beta')
    await expect(rows.nth(2)).toContainText('Gamma')
  })

  await test.step('drags the last queued game above the first', async () => {
    const gamma = page.locator('.DownloadItem--row', { hasText: 'Gamma' })
    const alpha = page.locator('.DownloadItem--row', { hasText: 'Alpha' })

    await gamma.dragTo(alpha, { targetPosition: { x: 120, y: 4 } })

    const rows = page.locator('.DownloadItem--row')
    await expect(rows.nth(0)).toContainText('Gamma')
    await expect(rows.nth(1)).toContainText('Alpha')
    await expect(rows.nth(2)).toContainText('Beta')
    await expect
      .poll(queuedAppNames)
      .toEqual(['current-game', 'gamma', 'alpha', 'beta'])
  })

  await test.step('hides the reorder arrows without a controller', async () => {
    const gamma = page.locator('.DownloadItem--row', { hasText: 'Gamma' })

    await expect(gamma.getByRole('button', { name: 'Move down' })).toBeHidden()
  })

  await test.step('moves a queued game with the gamepad arrows', async () => {
    await page.evaluate(() => document.body.classList.add('gamepad-active'))

    const gamma = page.locator('.DownloadItem--row', { hasText: 'Gamma' })
    const moveDown = gamma.getByRole('button', { name: 'Move down' })
    await expect(moveDown).toBeVisible()

    // The controller handler clicks the focused button programmatically, which
    // does not fire the pointer event that would hide the arrows again.
    await moveDown.evaluate((button: HTMLButtonElement) => button.click())

    const rows = page.locator('.DownloadItem--row')
    await expect(rows.nth(0)).toContainText('Alpha')
    await expect(rows.nth(1)).toContainText('Gamma')
    await expect(rows.nth(2)).toContainText('Beta')
    await expect
      .poll(queuedAppNames)
      .toEqual(['current-game', 'alpha', 'gamma', 'beta'])

    const alpha = page.locator('.DownloadItem--row', { hasText: 'Alpha' })
    const beta = page.locator('.DownloadItem--row', { hasText: 'Beta' })
    await expect(
      alpha.getByRole('button', { name: 'Move up' })
    ).toHaveAttribute('aria-disabled', 'true')
    await expect(
      beta.getByRole('button', { name: 'Move down' })
    ).toHaveAttribute('aria-disabled', 'true')

    await page.evaluate(() => document.body.classList.remove('gamepad-active'))
    await expect(moveDown).toBeHidden()
  })

  await test.step('keeps the running download at the head', async () => {
    const running = page.locator('.DownloadItem--hero')
    await expect(running).toContainText('Current Game')
    await expect(running.getByRole('button', { name: 'Move up' })).toHaveCount(
      0
    )
  })
})

electronTest('drops duplicated GOG redist entries', async (app, page) => {
  const userData = await app.evaluate(({ app }) => app.getPath('userData'))

  await app.evaluate(
    ({ ipcMain }, elements) => {
      ipcMain.emit('setDMQueueStub', elements)
    },
    [
      element('gog-redist', 'Galaxy Common Redistributables', 'gog'),
      element('gog-game', 'GOG Game', 'gog'),
      element('gog-redist', 'Galaxy Common Redistributables', 'gog')
    ]
  )

  await page
    .locator('.Sidebar')
    .locator('.Sidebar__item', { hasText: 'Downloads' })
    .click()

  await expect(page.locator('.DownloadItem--hero')).toContainText(
    'Galaxy Common Redistributables'
  )
  await expect(page.locator('.DownloadItem--row')).toHaveCount(1)
  await expect(page.locator('.DownloadItem--row')).toContainText('GOG Game')
  await expect
    .poll(() => readQueueAppNames(userData))
    .toEqual(['gog-redist', 'gog-game'])
})
