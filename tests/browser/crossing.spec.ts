import { expect, test, type Page } from '@playwright/test'

// A cold browser must fetch and compile the full Unicode engine before play.
test.setTimeout(90_000)

function dock(page: Page, index: number) {
  return page.locator('[data-dock="' + index + '"]')
}

async function start(page: Page) {
  await page.goto('/crossing.html')
  await page.getByRole('button', { name: 'Take the watch' }).click()
  await expect(page.getByRole('heading', { name: 'First light' })).toBeVisible()
}

test('drag a mark, undo, redo and revisit a solved stop after reload', async ({ page }) => {
  await start(page)
  await dock(page, 0).dragTo(dock(page, 1))
  const next = page.getByRole('button', { name: 'Sail on' })
  await expect(next).toBeVisible()
  await expect(dock(page, 1)).toBeDisabled()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(next).toHaveCount(0)
  await page.getByRole('button', { name: 'Redo' }).click()
  await next.click()
  await dock(page, 0).click()
  await dock(page, 2).click()
  await page.reload()
  await expect(dock(page, 2)).toHaveAccessibleName(/acute/)
  await page.getByRole('button', { name: 'Voyage' }).click()
  await page.getByRole('button', { name: /First light/ }).click()
  await expect(next).toBeVisible()
  await page.getByRole('button', { name: 'Restart' }).click()
  await page.reload()
  await page.getByRole('button', { name: 'Voyage' }).click()
  await page.getByRole('button', { name: /Crosswind/ }).click()
  await expect(dock(page, 2)).toHaveAccessibleName(/acute/)
})

test('keyboard selection, cancellation and sound preference survive navigation', async ({
  page,
}) => {
  await start(page)
  await page.getByRole('button', { name: 'Sound' }).click()
  await dock(page, 0).focus()
  await page.keyboard.press('Space')
  await expect(dock(page, 0)).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  await expect(dock(page, 0)).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Sail on' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Sound' })).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByRole('button', { name: 'Sail on' })).toBeVisible()
})

test.describe('touch play', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })
  test('tap to move without shifting the chart and inspect the rules', async ({ page }) => {
    await start(page)
    const source = dock(page, 0)
    const target = dock(page, 1)
    const before = await target.boundingBox()
    await source.tap()
    await expect(page.getByText(/Carrying.*acute/)).toBeVisible()
    expect(await target.boundingBox()).toEqual(before)
    await target.tap()
    await page.getByRole('button', { name: 'Sail on' }).tap()
    await page.getByRole('button', { name: 'Rules' }).tap()
    await expect(page.getByRole('dialog')).toContainText('Only the last piece lifts.')
    await page.getByRole('button', { name: 'Close rules' }).tap()
    await source.tap()
    await dock(page, 2).tap()
    await expect(dock(page, 2)).toHaveAccessibleName(/acute/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  })
})
