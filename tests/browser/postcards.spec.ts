import { test, expect } from '@playwright/test'

test('earned knowledge is collected and rendered on demand with a current share link', async ({
  page,
  browser,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Take the watch' }).click()
  await page.locator('[data-dock="0"]').click()
  await page.locator('[data-dock="1"]').click()
  const reward = page.getByRole('dialog', { name: 'New card' })
  const compass = await reward.locator('.plate-compass').boundingBox()
  expect(compass).not.toBeNull()
  expect(compass!.width).toBeCloseTo(compass!.height)
  await expect(reward.locator('.operator')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await reward.getByRole('button', { name: 'Share card' }).click()
  const gallery = page.getByRole('dialog', { name: 'Postcards' })
  const artwork = gallery.getByRole('img', { name: 'First light postcard' })
  await expect(artwork).toBeVisible()
  expect(
    await artwork.evaluate((e: HTMLImageElement) => [e.naturalWidth, e.naturalHeight]),
  ).toEqual([1080, 1350])
  const url = await gallery.getByRole('textbox', { name: 'Postcard link' }).inputValue()
  expect(new URL(url).host).toBe(new URL(page.url()).host)
  expect(new URL(url).hash).toBe('#card=first-light')
  const download = page.waitForEvent('download')
  await gallery.getByRole('button', { name: 'Save PNG' }).click()
  await (await download).saveAs(testInfo.outputPath('knowledge.png'))
  await gallery.getByRole('button', { name: 'Close postcards' }).click()
  await expect(artwork).toHaveCount(0)
  await reward.getByRole('button', { name: 'Sail on' }).click()
  await page.getByRole('button', { name: 'Postcards' }).click()
  await gallery.getByRole('button', { name: 'Knowledge' }).click()
  await expect(gallery.getByRole('button', { name: /First light/ })).toBeVisible()
  const saved = await page.evaluate(() => localStorage.getItem('unicodd.crossing.postcards.v1'))
  expect(JSON.parse(saved!)).toEqual([
    expect.objectContaining({ kind: 'knowledge', id: 'First light' }),
  ])
  const recipient = await browser.newPage()
  await recipient.goto(url)
  await expect(recipient.getByRole('img', { name: 'First light postcard' })).toBeVisible()
  expect(
    await recipient.evaluate(() => localStorage.getItem('unicodd.crossing.postcards.v1')),
  ).toBeNull()
  expect(await recipient.evaluate(() => localStorage.getItem('unicodd.crossing.v3'))).toBeNull()
  await recipient.close()
})

test('a shared expert stop is playable independently from the saved voyage', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/#challenge=the-bottleneck')
  const challenge = page.getByRole('dialog', { name: 'The Bottleneck' })
  await expect(challenge).toBeVisible()
  const first = challenge.locator('[data-fleet="0"] .name')
  await first.click()
  const other = challenge.locator('[data-fleet="1"] .name')
  await other.click()
  await expect(challenge.getByRole('button', { name: 'Undo', exact: true })).toBeEnabled()
  expect(await page.evaluate(() => localStorage.getItem('unicodd.crossing.v3'))).toBeNull()
  await challenge.getByRole('button', { name: 'Close shared challenge' }).click()
  await expect(page.getByRole('heading', { name: 'UNICODD', exact: true })).toBeVisible()
  await expect.poll(() => new URL(page.url()).hash).toBe('')
  await page.getByRole('button', { name: 'Voyage' }).click()
  await page.getByRole('button', { name: 'Expert', exact: true }).click()
  await expect(page.getByRole('button', { name: /The Bottleneck.*Locked/ })).toBeDisabled()
})

test('new postcards are announced until their preview has been opened', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Take the watch' }).click()
  await expect(page.locator('.postcard-badge')).toHaveCount(0)
  await page.locator('[data-dock="0"]').click()
  await page.locator('[data-dock="1"]').click()
  await page
    .getByRole('dialog', { name: 'New card' })
    .getByRole('button', { name: 'Sail on' })
    .click()
  await expect(page.locator('.postcard-badge')).toHaveText('1')
  await page.reload()
  await expect(page.locator('.postcard-badge')).toHaveText('1')
  await page.getByRole('button', { name: 'Postcards' }).click()
  const gallery = page.getByRole('dialog', { name: 'Postcards' })
  await expect(
    gallery.getByRole('button', { name: /Knowledge/ }).locator('.category-dot'),
  ).toBeVisible()
  await gallery.getByRole('button', { name: /Knowledge/ }).click()
  const card = gallery.getByRole('button', { name: /First light/ })
  await expect(card.locator('.new-mark')).toHaveText('New')
  await card.click()
  await expect(gallery.getByRole('img', { name: 'First light postcard' })).toBeVisible()
  await expect(page.locator('.postcard-badge')).toHaveCount(0)
  await gallery.getByRole('button', { name: 'Postcard collection' }).click()
  await expect(card.locator('.new-mark')).toHaveCount(0)
  await gallery.getByRole('button', { name: 'Close postcards' }).click()
  await page.reload()
  await expect(page.locator('.postcard-badge')).toHaveCount(0)
})

test('the rare collection advertises four sealed postcards without granting them', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/#postcards')
  const collection = page.getByRole('dialog', { name: 'Postcards' })
  await expect(collection.getByRole('button', { name: /Secrets 0 \/ 4/ })).toBeVisible()
  await expect(collection.locator('.secret-tile.sealed')).toHaveCount(4)
  await page.screenshot({ path: testInfo.outputPath('sealed-collection.png') })
  expect(
    await page.evaluate(() => localStorage.getItem('unicodd.crossing.postcards.v1')),
  ).toBeNull()
})
