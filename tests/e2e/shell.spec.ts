import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const pages = [
  '/',
  '/play',
  '/analysis',
  '/games',
  '/training',
  '/training/openings',
  '/training/openings/explorer',
  '/training/openings/italian',
  '/training/endgames',
  '/training/endgames/queen',
  '/training/tactics',
  '/progress',
  '/settings',
]

for (const colorScheme of ['light', 'dark'] as const) {
  for (const path of pages) {
    test(`${path} in ${colorScheme} is accessible and fits the screen`, async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', (error) => errors.push(error.message))
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text())
      })
      await page.emulateMedia({ colorScheme })
      await page.goto(`/#${path}`)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await page.waitForLoadState('networkidle')

      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(violations).toEqual([])
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow).toBe(0)
      expect(errors).toEqual([])
    })
  }
}

test('the chosen theme survives a reload', async ({ page }) => {
  await page.goto('/#/settings')
  await page.getByText('Dark', { exact: true }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked()
})

test('training opens when the browser blocks storage', async ({ page }) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('Blocked', 'SecurityError')
    }
  })
  await page.goto('/#/training/openings')
  await expect(page.getByRole('link', { name: /Italian Game/ })).toBeVisible()
  await page.goto('/#/training/openings/italian')
  await expect(page.getByRole('region', { name: 'Practice' })).toBeVisible()
  await page.goto('/#/training/endgames')
  await expect(page.getByRole('link', { name: /King and queen/ })).toBeVisible()
})

test('makes no requests to other servers', async ({ page }) => {
  const external: string[] = []
  page.on('request', (request) => {
    const { protocol, hostname } = new URL(request.url())
    if (protocol.startsWith('http') && hostname !== 'localhost') external.push(request.url())
  })
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  expect(external).toEqual([])
})

test.describe('offline', () => {
  test.use({ serviceWorkers: 'allow' })

  test('opens and runs the engine without a connection', async ({ page, context }) => {
    await page.goto('/#/settings')
    await expect(page.getByText('The app is stored on this device')).toBeVisible()
    await context.setOffline(true)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings')
    // A stored file opens as itself, not as the app.
    const licenses = await page.getByRole('link', { name: /Licenses/ }).getAttribute('href')
    const notices = await page.goto(new URL(licenses ?? '', page.url()).href)
    expect(await notices?.text()).toContain('stockfish')
    // Pages, data and the engine that this visit hasn't loaded yet.
    await page.goto('/#/training/openings/explorer')
    await expect(page.getByRole('button', { name: '1. e4' })).toBeVisible()
    await page.goto('/#/analysis')
    await page.getByRole('button', { name: 'I understand, turn it on' }).click()
    await expect(page.getByTestId('recommendation')).toBeVisible({ timeout: 20_000 })
  })

  test('has what a browser needs to install it', async ({ page, request }) => {
    await page.goto('/')
    const link = page.locator('link[rel="manifest"]')
    const response = await request.get(
      new URL((await link.getAttribute('href')) ?? '', page.url()).href,
    )
    const manifest = (await response.json()) as { icons: { src: string }[]; display: string }
    expect(manifest.display).toBe('standalone')
    for (const { src } of manifest.icons) expect((await request.get(`/${src}`)).ok()).toBe(true)
  })
})
