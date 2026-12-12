import { expect, test } from '@playwright/test'
import { electronTest } from './helpers'

electronTest('Add game presets', async (app, page) => {
  await test.step('shows the preset picker', async () => {
    await page
      .getByRole('button', { name: /add game/i })
      .first()
      .click()
    await expect(page.locator('.presetPicker')).toBeVisible()
    await expect(page.getByTestId('preset-battlenet')).toBeVisible()
    await expect(page.getByTestId('preset-xbox-cloud')).toBeVisible()
  })

  await test.step('returns to the picker from a launcher preset', async () => {
    await page.getByTestId('preset-battlenet').click()
    await expect(page.locator('.sideloadCompatForm')).toBeVisible()
    await expect(page.locator('.sideloadFooterMetadata')).toContainText(
      'Battle.net'
    )

    await page.getByText('Advanced', { exact: true }).click()
    await expect(
      page.getByRole('button', { name: /run winetricks/i })
    ).toBeVisible()
    await expect(
      page.getByText('Environment variables', { exact: true })
    ).toBeVisible()

    await page.getByRole('button', { name: /^back$/i }).click()
    await expect(page.locator('.presetPicker')).toBeVisible()
  })

  await test.step('offers a silent install for Ubisoft Connect', async () => {
    await page.getByTestId('preset-ubisoft-connect').click()
    await expect(page.locator('.sideloadCompatForm')).toBeVisible()
    await expect(
      page.getByText('Silent installation', { exact: true })
    ).toBeVisible()
    await page.getByRole('button', { name: /^back$/i }).click()
    await expect(page.locator('.presetPicker')).toBeVisible()
  })

  await test.step('adds a web app preset in one click', async () => {
    await page.getByTestId('preset-xbox-cloud').click()
    await expect(page.locator('#sideload-game-url')).toHaveValue(
      'https://www.xbox.com/play'
    )
    await expect(page.locator('#launch-fullscreen')).toBeChecked()

    await page.getByRole('button', { name: /^finish$/i }).click()
    await expect(page.locator('.presetPicker')).toBeHidden()
    await expect(
      page.getByText('Xbox Cloud Gaming', { exact: true }).first()
    ).toBeVisible()
  })

  await test.step('marks installed presets and warns before reuse', async () => {
    await page
      .getByRole('button', { name: /add game/i })
      .first()
      .click()
    const xboxCard = page.getByTestId('preset-xbox-cloud')
    await expect(xboxCard).toHaveClass(/presetCard--installed/)

    await xboxCard.click()
    await expect(page.getByText(/is already installed/i)).toBeVisible()
    await page.getByRole('button', { name: /^continue anyway$/i }).click()
    await expect(page.locator('#sideload-game-url')).toBeVisible()
  })
})
