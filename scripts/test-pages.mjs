import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'

const port = Number(process.env.PLAYWRIGHT_TEST_PORT ?? 41741)
const base = '/unicodd/'
const url = `http://127.0.0.1:${port}${base}`
const server = spawn(
  process.execPath,
  [
    'node_modules/vite/bin/vite.js',
    'preview',
    '--host',
    '127.0.0.1',
    '--port',
    String(port),
    '--base',
    base,
    '--strictPort',
  ],
  { stdio: 'inherit', windowsHide: true },
)
let browser
try {
  for (let attempt = 0; ; attempt++) {
    try {
      if ((await fetch(url)).ok) break
    } catch {}
    if (attempt === 80 || server.exitCode !== null) throw Error('Preview server did not start')
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('response', (response) => {
    if (!response.ok() && response.url().startsWith(url))
      errors.push(response.status() + ' ' + response.url())
  })
  page.on('requestfailed', (request) => {
    if (request.url().startsWith(url) && request.failure()?.errorText !== 'net::ERR_ABORTED')
      errors.push(request.url() + ': ' + request.failure()?.errorText)
  })
  await page.goto(url)
  await page.getByRole('button', { name: 'Take the watch' }).click()
  assert.equal(new URL(page.url()).pathname, base + 'crossing.html')
  const icons = await page
    .locator('link[rel="icon"], link[rel="apple-touch-icon"]')
    .evaluateAll((links) => links.map((link) => link.href))
  assert.equal(icons.length, 3)
  for (const icon of icons) {
    assert.ok(icon.startsWith(url))
    assert.ok((await page.request.get(icon)).ok(), 'Missing icon: ' + icon)
  }

  await page.locator('[data-dock="0"]').click()
  await page.locator('[data-dock="1"]').click()
  await page
    .getByRole('dialog', { name: 'New card' })
    .getByRole('button', { name: 'Share card' })
    .click()
  const gallery = page.getByRole('dialog', { name: 'Postcards' })
  const image = gallery.getByRole('img', { name: 'First light postcard' })
  await image.waitFor()
  assert.deepEqual(
    await image.evaluate((img) => [img.naturalWidth, img.naturalHeight]),
    [1080, 1350],
  )
  const link = await gallery.getByRole('textbox', { name: 'Postcard link' }).inputValue()
  assert.equal(link, url + 'crossing.html#card=first-light')
  const guest = await browser.newPage()
  await guest.goto(link)
  await guest.getByRole('img', { name: 'First light postcard' }).waitFor()
  assert.equal(await guest.evaluate(() => localStorage.getItem('unicodd.crossing.v3')), null)
  assert.deepEqual(errors, [])
  console.log('Pages subpath: entry navigation, WASM, puzzle, PNG and shared link verified.')
} finally {
  await browser?.close()
  if (server.exitCode === null) {
    server.kill()
    await once(server, 'exit')
  }
}
