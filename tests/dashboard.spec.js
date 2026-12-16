import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (error) => {
    throw error
  })
  await page.goto('/')
  await expect(page.locator('#total')).toHaveText('3,292,679')
})

test('filtered summary, expanded views and table stay in sync', async ({ page }) => {
  await expect(page.locator('.charts canvas')).toHaveCount(4)
  await page.getByRole('button', { name: '2012' }).click()
  await expect(page.locator('#total')).toHaveText('2,049,576')
  await page.getByLabel('Day type').selectOption('weekend')
  await expect(page.locator('#total')).toHaveText('565,017')
  await expect(page.locator('#hour')).toHaveText('1 PM')
  for (const [key, count] of [
    ['trend', 12],
    ['mix', 2],
    ['hours', 24],
    ['days', 2],
  ]) {
    await page.locator('#panel-' + key + ' canvas').click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('2012 / Weekends')
    await dialog.getByText('View chart data').click()
    await expect(dialog.locator('tbody tr')).toHaveCount(count)
    await page.keyboard.press('Escape')
    await expect(dialog).not.toBeVisible()
  }
  await page.locator('#nav-explorer').click()
  await expect(page.locator('#matches')).toHaveText('105 of 105 days')
  await page.locator('#next').click()
  await expect(page.locator('#page-count')).toHaveText('Page 2 of 9')
  await page.locator('[data-sort="total"]').click()
  await expect(page.locator('#records tr').first()).toContainText('8,714')
  await page.locator('#query').fill('Nothing found')
  await expect(page.locator('#export')).toBeDisabled()
  await page.locator('#clear-search').click()
  await expect(page.locator('#export')).toBeEnabled()
  await page.locator('#nav-overview').click()
  await expect(page.locator('#total')).toHaveText('565,017')
})

test('grouping controls and detail tables use the selected interval', async ({ page }) => {
  await page.locator('#panel-trend select').selectOption('Quarterly')
  await page.locator('#panel-trend h2 button').press('Enter')
  const dialog = page.locator('#detail')
  await dialog.locator('summary').focus()
  await page.keyboard.press('Enter')
  await expect(dialog.locator('tbody tr')).toHaveCount(4)
  await dialog.locator('select').selectOption('Daily')
  await expect(dialog.locator('tbody tr')).toHaveCount(366)
  await expect(dialog.locator('tbody tr').nth(59)).toContainText('Feb 29')
  await expect(dialog.locator('tbody tr').nth(59)).toContainText('—')
  await dialog.locator('canvas').click()
  await expect(dialog).not.toBeVisible()
  await expect(page.locator('#panel-trend h2 button')).toBeFocused()
  await page.locator('#panel-hours select').selectOption('Total')
  await expect(page.locator('#panel-hours')).toContainText('336,860 rides')
  await page.locator('nav [data-about]').click()
  await expect(page.getByRole('dialog').getByText('Bike Sharing Dataset')).toHaveAttribute(
    'href',
    'https://doi.org/10.24432/C5W894',
  )
})

test('chart moves visibly from the clicked card to the center and back', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const card = page.locator('#panel-mix')
  const dialog = page.locator('#detail')
  await card.locator('.chart-key button').last().click()
  await expect(dialog).toBeHidden()
  await card.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const start = await card.evaluate((el) => {
    const source = el.getBoundingClientRect()
    el.click()
    const modal = document.querySelector('#detail')
    const rect = modal.getBoundingClientRect()
    return {
      offset: rect.left + rect.width / 2 - (source.left + source.width / 2),
      scale: rect.width / modal.offsetWidth,
      opacity: getComputedStyle(modal).opacity,
    }
  })
  expect(Math.abs(start.offset)).toBeLessThan(2)
  expect(start.scale).toBeLessThan(0.7)
  expect(start.opacity).toBe('1')
  await expect(dialog).toHaveCSS('transform', 'none')
  const bounds = await dialog.boundingBox()
  const viewport = page.viewportSize()
  expect(Math.abs(bounds.x + bounds.width / 2 - viewport.width / 2)).toBeLessThan(2)
  expect(Math.abs(bounds.y + bounds.height / 2 - viewport.height / 2)).toBeLessThan(2)
  await dialog.locator('.chart-key button').first().click()
  await expect(dialog).toBeVisible()
  await page.mouse.click(5, 5)
  await expect(dialog).toBeHidden()
  await card.click({ position: { x: 15, y: 20 } })
  await expect(dialog).toBeVisible()
  await dialog.locator('canvas').click()
  await expect(dialog).toBeHidden()
})

test('CSV export honors filters and search across pages', async ({ page }) => {
  async function downloadRows() {
    const promise = page.waitForEvent('download')
    await page.locator('#export').click()
    const download = await promise
    const file = await readFile(await download.path(), 'utf8')
    return file.trim().split('\r\n').slice(1)
  }
  await page.locator('[data-year="2011"]').click()
  await page.locator('#days').selectOption('weekend')
  const selection = await downloadRows()
  expect(selection.length).toBe(105)
  expect(selection.reduce((acc, row) => acc + Number(row.split(',')[4]), 0)).toBe(356817)
  await page.locator('#nav-explorer').click()
  await page.locator('#query').fill('Saturday')
  const matches = await downloadRows()
  expect(matches.length).toBe(53)
  expect(matches.every((r) => r.startsWith('2011-') && r.includes(',Sat,'))).toBe(true)
})

test('charts resize without page overflow, including phone widths and reduced motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload()
  await expect(page.locator('#peak-date')).toHaveText('Sep 15, 2012')
  for (const width of [1440, 1024, 768, 390, 320, 1280]) {
    await page.setViewportSize({ width, height: 850 })
    await expect
      .poll(() =>
        page.evaluate(() => {
          const charts = [...document.querySelectorAll('.charts canvas')]
          return (
            document.documentElement.scrollWidth <= innerWidth &&
            charts.every((canvas) => {
              const bounds = canvas.getBoundingClientRect()
              return (
                bounds.width > 200 &&
                bounds.right <= innerWidth &&
                bounds.height > 160 &&
                Math.abs(bounds.width - canvas.width / devicePixelRatio) <= 2
              )
            })
          )
        }),
      )
      .toBe(true)
  }
})

test('touch navigation, filters and search fit narrow screens', async ({ browser }) => {
  const page = await browser.newPage({
    viewport: { width: 360, height: 790 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  })
  await page.goto('/')
  await page.locator('[data-year="2011"]').tap()
  await expect(page.locator('#total')).toHaveText('1,243,103')
  await page.locator('#panel-hours canvas').tap()
  await expect(page.locator('#detail')).toBeVisible()
  await page.locator('#large-chart canvas').tap()
  await expect(page.locator('#detail')).toBeHidden()
  await page.locator('#nav-explorer').tap()
  await page.locator('#query').fill('Jul 4')
  await expect(page.locator('#records')).toContainText('6,043')
  await expect(page.locator('#records tr')).toHaveCount(1)
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(360)
  await page.close()
})
