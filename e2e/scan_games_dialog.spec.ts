import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import {
  _electron as electron,
  ElectronApplication,
  expect,
  Page,
  test
} from '@playwright/test'

declare const window: { api: typeof import('../src/preload/api').default }

const main_js = join(__dirname, '../build/main/main.js')

async function launch(home: string): Promise<{
  app: ElectronApplication
  page: Page
}> {
  const app = await electron.launch({
    args: [main_js],
    env: { ...process.env, CI: 'e2e', HOME: home, USERPROFILE: home }
  })
  const page = await app.firstWindow()
  await page.locator('.Sidebar').waitFor({ state: 'visible' })
  return { app, page }
}

test('keeps scan games dialog footer visible on a 400px-tall viewport', async () => {
  const home = mkdtempSync(join(tmpdir(), 'heroic-e2e-scan-'))
  const { app, page } = await launch(home)

  try {
    await page.evaluate(async () => {
      window.api.addNewApp({
        runner: 'sideload',
        app_name: 'scan-modal-test',
        title: 'Scan Modal Test',
        art_cover: '',
        art_square: '',
        presetId: 'battlenet',
        install: {
          executable: '/tmp/fake.exe',
          platform: 'windows',
          is_dlc: false
        },
        is_installed: true,
        canRunOffline: true
      })
      await window.api.refreshLibrary()
    })

    const gameLink = page
      .locator('a[href*="/gamepage/sideload/scan-modal-test"]')
      .first()
    await expect(gameLink).toBeAttached()
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].setContentSize(800, 400)
    })
    await expect
      .poll(() => page.evaluate(() => window.innerHeight))
      .toBeLessThanOrEqual(420)

    await gameLink.evaluate((el) => (el as HTMLElement).click())
    const scanButton = page.locator('.gameActions__scan')
    await expect(scanButton).toBeAttached()
    await scanButton.evaluate((el) => (el as HTMLElement).click())

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog.locator('.scanGamesDialog__subtitle')).toBeVisible()
    await expect(dialog.locator('.scanGamesDialog__status')).toHaveCount(0, {
      timeout: 15_000
    })

    const metrics = await page.evaluate(() => {
      const paper = document.querySelector<HTMLElement>(
        '.MuiDialog-paper.Modal'
      )
      const content = document.querySelector<HTMLElement>('.Modal__content')
      const footer = document.querySelector<HTMLElement>('.Modal__footer')
      if (!paper || !content || !footer) return null
      const paperRect = paper.getBoundingClientRect()
      const footerRect = footer.getBoundingClientRect()
      return {
        paperBottom: paperRect.bottom,
        footerTop: footerRect.top,
        footerBottom: footerRect.bottom,
        contentMinHeight: getComputedStyle(content).minHeight,
        buttons: [...footer.querySelectorAll<HTMLButtonElement>('button')]
          .filter((button) => !button.disabled)
          .map((button) => {
            const rect = button.getBoundingClientRect()
            const hit = document.elementFromPoint(
              rect.left + rect.width / 2,
              rect.top + rect.height / 2
            )
            return {
              text: button.textContent?.trim(),
              withinPaper: rect.bottom <= paperRect.bottom + 0.5,
              clickable: Boolean(
                hit && (hit === button || button.contains(hit))
              )
            }
          })
      }
    })

    expect(metrics).not.toBeNull()
    expect(metrics!.footerTop).toBeGreaterThanOrEqual(0)
    expect(metrics!.footerBottom).toBeLessThanOrEqual(
      metrics!.paperBottom + 0.5
    )
    expect(parseFloat(metrics!.contentMinHeight)).toBeLessThan(200)
    expect(metrics!.buttons).toEqual([
      { text: 'Rescan', withinPaper: true, clickable: true },
      { text: 'Cancel', withinPaper: true, clickable: true }
    ])
  } finally {
    await app.close()
    rmSync(home, { recursive: true, force: true })
  }
})
