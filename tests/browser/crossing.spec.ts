import { expect, test, type Page } from '@playwright/test'
import {
  cableInitial,
  cableMove,
  cableSolved,
  cableStages,
  type CableSpec,
} from '../../src/crossing/cable.ts'

// A cold browser must fetch and compile the full Unicode engine before play.
test.setTimeout(90_000)

function dock(page: Page, index: number) {
  return page.locator('[data-dock="' + index + '"]')
}

async function start(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Take the watch' }).click()
  await expect(page.getByRole('heading', { name: 'First light' })).toBeVisible()
}

test('drag a mark, undo, redo and revisit a solved stop after reload', async ({ page }) => {
  await start(page)
  await expect(page.locator('.lamp-key')).toHaveCount(0)
  await expect(dock(page, 0).locator('.flag')).toHaveCount(0)
  await expect(dock(page, 1).locator('.flag')).toBeVisible()
  await dock(page, 0).dragTo(dock(page, 1))
  const reward = page.getByRole('dialog', { name: 'New card' })
  await expect(reward).toBeVisible()
  await expect(reward).toHaveCSS('animation-name', 'reward-card-pop')
  await expect(reward).toContainText('U+0301')
  await expect(reward.getByRole('button', { name: 'Sail on' })).toBeVisible()
  await reward.getByRole('button', { name: 'Close logbook' }).click()
  const next = page.getByRole('button', { name: 'Sail on' })
  await expect(next).toBeVisible()
  await expect(dock(page, 1)).toBeDisabled()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(next).toHaveCount(0)
  await page.getByRole('button', { name: 'Redo' }).click()
  await page.waitForTimeout(500)
  await expect(reward).toBeHidden()
  await next.click()
  await expect(dock(page, 0).locator('.tabs .top')).toBeVisible()
  await expect(dock(page, 0).locator('.tabs .top svg')).toHaveCount(0)
  await dock(page, 0).click()
  await dock(page, 2).click()
  await page.reload()
  await expect(dock(page, 2)).toHaveAccessibleName(/acute/)
  await page.getByRole('button', { name: 'Voyage' }).click()
  await page.locator('[data-port="Lights"]').click()
  await page.getByRole('button', { name: /First light/ }).click()
  await expect(next).toBeVisible()
  await page.getByRole('button', { name: 'Restart' }).click()
  await page.reload()
  await page.getByRole('button', { name: 'Voyage' }).click()
  await page.locator('[data-port="Lights"]').click()
  await page.getByRole('button', { name: /Crosswind/ }).click()
  await expect(dock(page, 2)).toHaveAccessibleName(/acute/)
})

test('keyboard selection, cancellation and sound preference survive navigation', async ({
  page,
}) => {
  await start(page)
  await page.getByRole('button', { name: 'Settings' }).click()
  const settings = page.getByRole('dialog', { name: 'Settings' })
  await settings.getByRole('slider', { name: 'Sound effects volume' }).press('Home')
  await settings.getByRole('slider', { name: 'Music volume' }).press('Home')
  await settings.getByRole('button', { name: 'Done' }).click()
  await dock(page, 0).focus()
  await page.keyboard.press('Space')
  await expect(dock(page, 0)).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  await expect(dock(page, 0)).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  const reward = page.getByRole('dialog', { name: 'New card' })
  await expect(reward).toBeVisible()
  await expect(reward.getByRole('button', { name: 'Sail on' })).toBeFocused()
  await page.keyboard.press('Escape')
  await page.reload()
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(settings.getByRole('slider', { name: 'Sound effects volume' })).toHaveValue('0')
  await expect(settings.getByRole('slider', { name: 'Music volume' })).toHaveValue('0')
  await settings.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByRole('button', { name: 'Sail on' })).toBeVisible()
})

test('chapter entry preserves skipped stages and independently restores a solved sign', async ({
  page,
}) => {
  await page.goto('/crossing.html')
  await page.getByRole('button', { name: 'Voyage' }).click()
  await page.locator('[data-port="Signs"]').click()
  await page.getByRole('button', { name: /The other way/ }).click()
  await page.locator('[data-gap="1"]').click()
  const reward = page.getByRole('dialog', { name: 'New card' })
  await expect(reward).toBeVisible()
  await reward.getByRole('button', { name: 'Close logbook' }).click()
  await expect(page.getByRole('button', { name: 'Sail on' })).toBeVisible()
  await page.getByRole('button', { name: 'Restart' }).click()
  await page.reload()
  await page.getByRole('button', { name: 'Voyage' }).click()
  await expect(page.locator('[data-port="Lights"]')).toContainText('0 / 8')
  await expect(page.locator('[data-port="Signs"]')).toContainText('1 / 6')
  await page.locator('[data-port="Signs"]').click()
  await page.getByRole('button', { name: /Seat twelve/ }).click()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Seat twelve' })).toBeVisible()
  await page.getByRole('button', { name: 'Voyage' }).click()
  await page.locator('[data-port="Fleet"]').click()
  await page.getByRole('button', { name: /Last in line/ }).click()
  await page.reload()
  await expect(page.locator('[data-fleet="0"]')).toBeVisible()
})

test('keeps an earned card through undo and reload and shows port requirements', async ({
  page,
}) => {
  await start(page)
  await dock(page, 0).click()
  await dock(page, 1).click()
  await expect(page.getByRole('dialog', { name: 'New card' })).toContainText('U+0301')
  await page.getByRole('button', { name: 'Close logbook' }).click()
  await page.getByRole('button', { name: 'Undo' }).click()
  await page.reload()
  await page.getByRole('button', { name: 'Logbook' }).click()
  await page.locator('[data-card="0"]').click()
  await expect(page.getByRole('dialog')).toContainText('First light')
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Sail on' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Close logbook' }).click()
  await page.getByRole('button', { name: 'Voyage' }).click()
  await page.locator('[data-port="Narrows"]').click()
  await expect(page.getByRole('dialog')).toContainText('Lights 1 / 3')
  await expect(page.getByRole('button', { name: /Two flags/ })).toBeDisabled()
  await page.getByRole('button', { name: 'Chart' }).click()
  await expect(page.locator('[data-port="Narrows"]')).toBeFocused()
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
    const reward = page.getByRole('dialog', { name: 'New card' })
    await expect(reward).toBeVisible()
    await reward.getByRole('button', { name: 'Sail on' }).tap()
    await expect(reward).toBeHidden()
    await page.getByRole('button', { name: 'Rules' }).tap()
    await expect(page.getByRole('dialog')).toContainText('Only the last piece lifts.')
    await page.getByRole('button', { name: 'Close rules' }).tap()
    await source.tap()
    await dock(page, 2).tap()
    await expect(dock(page, 2)).toHaveAccessibleName(/acute/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  })
})

test('Radio previews each receiver’s complete resulting queue', async ({ page }) => {
  await page.goto('/crossing.html')
  await page.getByRole('button', { name: 'Voyage' }).click()
  await page.locator('[data-port="Radio"]').click()
  await page.getByRole('button', { name: /Broken bearing/ }).click()
  const a = page.locator('[data-wire="0"]')
  const b = page.locator('[data-wire="1"]')
  const c = page.locator('[data-wire="2"]')
  const before = await b.locator('.queue bdi').allTextContents()
  await expect(page.locator('.queue .cell.front')).toHaveCount(0)
  for (const wire of [a, b, c]) await expect(wire.locator('.capacity')).toBeHidden()
  await c.click()
  await expect(a.locator('.capacity')).toBeVisible()
  await expect(c.locator('.capacity')).toBeHidden()
  await expect(a.locator('.capacity-label')).toHaveText('3/4 bytes')
  await expect(a.locator('.capacity-bar .occupied')).toHaveAttribute('data-size', '3')
  await expect(a.locator('.capacity-bar .free')).toHaveCount(1)
  await c.click()
  await a.click()
  await expect(a.locator('.capacity')).toBeHidden()
  await expect(b.locator('.capacity')).toBeVisible()
  await expect(c.locator('.capacity')).toBeVisible()
  await expect(a).toHaveCSS('background-color', 'rgb(11, 35, 49)')
  await expect(b).toHaveCSS('background-color', 'rgb(23, 67, 82)')
  await expect(b.locator('.capacity-label')).toHaveText('2/4 bytes')
  await expect(b.locator('.capacity-bar .occupied')).toHaveAttribute('data-size', '2')
  await expect(c.locator('.capacity-label')).toHaveText('8/8 bytes')
  await expect(c.locator('.capacity-bar .occupied')).toHaveCount(2)
  await expect(c.locator('.capacity-bar .occupied').first()).toHaveAttribute('data-size', '4')
  await expect(c.locator('.capacity-bar .free')).toHaveCount(0)
  await expect(a.locator('.queue .ghost')).toHaveCount(0)
  await expect(page.locator('.ruler, .changed')).toHaveCount(0)
  await expect(b.locator('.queue bdi')).toHaveText(['B', 'A'])
  await expect(c.locator('.queue bdi')).toHaveText(['\u2693', 'A', '\u{1f41f}'])
  expect(await b.locator('.queue .cell:not(.ghost) bdi').allTextContents()).toEqual(before)
  await expect(b.locator('.queue .ghost bdi')).toHaveText(['A'])
  await expect(c.locator('.queue .ghost bdi')).toHaveText(['A', '\u{1f41f}'])
  await expect(b.locator('.queue .ghost')).toHaveCSS('border-top-style', 'dashed')
  await page.keyboard.press('Escape')
  await expect(page.locator('.queue .ghost')).toHaveCount(0)
  for (const wire of [a, b, c]) await expect(wire.locator('.capacity')).toBeHidden()
  await a.click()
  const expected = await b.locator('.queue bdi').allTextContents()
  await b.click()
  expect(await b.locator('.queue bdi').allTextContents()).toEqual(expected)
  await expect(page.locator('.queue .ghost')).toHaveCount(0)
  for (const wire of [a, b, c]) await expect(wire.locator('.capacity')).toBeHidden()
  await expect(
    page.getByRole('dialog', { name: 'New card' }).getByRole('button', { name: 'Sail on' }),
  ).toBeVisible()
})

function solveCable(spec: CableSpec) {
  const start = cableInitial(spec)
  const positions: { board: string[]; moves: [number, number][] }[] = [{ board: start, moves: [] }]
  const seen = new Set([JSON.stringify(start)])
  for (const { board, moves } of positions) {
    if (cableSolved(spec, board)) return moves
    for (const from of board.keys()) {
      for (const to of board.keys()) {
        const result = cableMove(spec, board, from, to)
        if ('error' in result) continue
        const key = JSON.stringify(result.board)
        if (seen.has(key)) continue
        seen.add(key)
        positions.push({ board: result.board, moves: [...moves, [from, to]] })
      }
    }
  }
  throw new Error('Unsolvable radio board')
}

test('Radio shows transformed arrivals and fits the narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/crossing.html')
  await page.getByRole('button', { name: 'Voyage' }).click()
  await page.locator('[data-port="Radio"]').click()
  await page.getByRole('button', { name: /Broken bearing/ }).click()
  for (const stage of cableStages.slice(0, 5)) {
    for (const [from, to] of solveCable(stage.cable!)) {
      await page.locator(`[data-wire="${from}"]`).click()
      await page.locator(`[data-wire="${to}"]`).click()
    }
    await page
      .getByRole('dialog', { name: 'New card' })
      .getByRole('button', { name: 'Sail on' })
      .click()
  }
  await expect(page.getByRole('heading', { name: 'Double image' })).toBeVisible()
  const a = page.locator('[data-wire="0"]')
  const b = page.locator('[data-wire="1"]')
  const c = page.locator('[data-wire="2"]')
  await a.click()
  await expect(b.locator('.queue bdi')).toHaveText(['\u{1f41f}', '\u00c9'])
  await expect(c.locator('.queue bdi')).toHaveText(['\u2693', 'B', 'E', '\u25cc\u0301'])
  await expect(b.locator('.queue .ghost bdi')).toHaveText(['\u00c9'])
  await expect(c.locator('.queue .ghost bdi')).toHaveText(['E', '\u25cc\u0301'])
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  for (const wire of [b, c]) {
    const station = await wire.locator('.station').boundingBox()
    const queue = await wire.locator('.queue').boundingBox()
    const goal = await wire.locator('.goal').boundingBox()
    expect(queue!.x + queue!.width).toBeLessThanOrEqual(goal!.x)
    expect(station!.x + station!.width).toBeLessThanOrEqual(goal!.x)
  }
  const expected = await b.locator('.queue bdi').allTextContents()
  await b.click()
  expect(await b.locator('.queue bdi').allTextContents()).toEqual(expected)
})

test('game animations still play with system reduced motion enabled', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await start(page)
  await expect(page.locator('.clouds path').first()).not.toHaveCSS('animation-name', 'none')
  await dock(page, 0).click()
  await dock(page, 1).click()
  const reward = page.getByRole('dialog', { name: 'New card' })
  await expect(reward).toBeVisible()
  await expect(reward).toHaveCSS('animation-name', 'reward-card-pop')
  await reward.getByRole('button', { name: 'Sail on' }).click()
  await expect(reward).toBeHidden()
  await expect(page.getByRole('heading', { name: 'Crosswind' })).toBeVisible()
})

test('settings migrate mute preferences, adjust volumes and persist game-only reduced motion', async ({
  page,
}) => {
  await page.addInitScript(() => {
    // Observe the actual audio element and effects master gain, not just stored slider values.
    const audio = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume')!
    Object.defineProperty(HTMLMediaElement.prototype, 'volume', {
      ...audio,
      set(this: HTMLMediaElement, value: number) {
        audio.set!.call(this, value)
        Object.defineProperty(window, '__testMusic', { value: this, configurable: true })
      },
    })
    const createGain = AudioContext.prototype.createGain
    AudioContext.prototype.createGain = function () {
      const gain = createGain.call(this)
      if (!('__testEffects' in window))
        Object.defineProperty(window, '__testEffects', { value: gain })
      return gain
    }
    if (!localStorage.getItem('unicodd.crossing.settings')) {
      localStorage.setItem('unicodd.crossing.music', 'off')
      localStorage.setItem('unicodd.crossing.sound', 'on')
    }
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 390, height: 844 })
  await start(page)
  await page.getByRole('button', { name: 'Settings' }).click()
  const settings = page.getByRole('dialog', { name: 'Settings' })
  const music = settings.getByRole('slider', { name: 'Music volume' })
  const effects = settings.getByRole('slider', { name: 'Sound effects volume' })
  const motion = settings.getByRole('switch', { name: 'Reduce motion' })
  await expect(music).toHaveValue('0')
  await expect(effects).toHaveValue('100')
  await expect(motion).toHaveAttribute('aria-checked', 'false')
  await music.fill('35')
  await effects.fill('65')
  await expect
    .poll(() =>
      page.evaluate(() => {
        const audio = (window as unknown as { __testMusic: HTMLMediaElement }).__testMusic
        return Math.round(audio.volume * 100)
      }),
    )
    .toBe(35)
  await expect
    .poll(() =>
      page.evaluate(() => {
        const effects = (window as unknown as { __testEffects: GainNode }).__testEffects
        return Math.round(effects.gain.value * 100)
      }),
    )
    .toBe(65)
  await motion.click()
  await expect(motion).toHaveAttribute('aria-checked', 'true')
  await expect(page.locator('.clouds path').first()).toHaveCSS('animation-name', 'none')
  await settings.getByRole('button', { name: 'Done' }).click()
  await page.reload()
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(music).toHaveValue('35')
  await expect(effects).toHaveValue('65')
  await expect(motion).toHaveAttribute('aria-checked', 'true')
  await settings.getByRole('button', { name: 'Done' }).click()
  await dock(page, 0).click()
  await dock(page, 1).click()
  const reward = page.getByRole('dialog', { name: 'New card' })
  await expect(reward).toBeVisible()
  await expect(reward).toHaveCSS('animation-name', 'none')
  await reward.getByRole('button', { name: 'Sail on' }).click()
  await page.getByRole('button', { name: 'Settings' }).click()
  await motion.click()
  await expect(page.locator('.clouds path').first()).not.toHaveCSS('animation-name', 'none')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})

test('Voyage route map connects chapters and branches on desktop and mobile', async ({
  page,
}, testInfo) => {
  await start(page)
  await page.getByRole('button', { name: 'Voyage' }).click()
  const voyage = page.getByRole('dialog', { name: 'Voyage' })
  await expect(voyage.locator('[data-route="main"]')).toHaveCount(6)
  await expect(voyage.locator('[data-route="side"]')).toHaveCount(2)
  await expect(voyage.locator('[data-port="Lights"]')).toHaveAttribute('aria-current', 'location')
  await expect(voyage.locator('[data-port="Narrows"]')).toContainText('0 / 3')
  await expect(voyage.locator('[data-port="Narrows"]')).toHaveClass(/locked/)
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    await expect(voyage).toBeVisible()
    const map = voyage.locator('.route-map')
    const visibleRoute = map.locator(width <= 580 ? '.mobile-route' : '.desktop-route')
    await expect(visibleRoute).toBeVisible()
    await expect(visibleRoute.locator('.branch-line')).toHaveCount(5)
    const bounds = await map.boundingBox()
    const ports = await voyage.locator('[data-port]').all()
    const rects = await Promise.all(ports.map((port) => port.boundingBox()))
    for (const item of ports) {
      expect(
        await item.evaluate((element) => {
          const heading = element.querySelector('.port-heading')!
          const name = heading.querySelector('strong')!
          const range = document.createRange()
          range.selectNodeContents(name)
          const text = range.getBoundingClientRect()
          const status = heading.querySelector('.port-status')
          return (
            text.right <=
            (status?.getBoundingClientRect().left ?? heading.getBoundingClientRect().right) + 1
          )
        }),
      ).toBe(true)
    }
    for (const rect of rects) {
      expect(rect!.x).toBeGreaterThanOrEqual(bounds!.x)
      expect(rect!.x + rect!.width).toBeLessThanOrEqual(bounds!.x + bounds!.width + 1)
      expect(rect!.y).toBeGreaterThanOrEqual(bounds!.y)
      expect(rect!.y + rect!.height).toBeLessThanOrEqual(bounds!.y + bounds!.height + 1)
    }
    for (let i = 0; i < rects.length; i++)
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i]!,
          b = rects[j]!
        expect(
          a.x + a.width <= b.x ||
            b.x + b.width <= a.x ||
            a.y + a.height <= b.y ||
            b.y + b.height <= a.y,
        ).toBe(true)
      }
    if (process.env.VOYAGE_PREVIEW)
      await page.screenshot({ path: testInfo.outputPath(`voyage-${width}.png`) })
  }
  await voyage.locator('[data-port="Narrows"]').click()
  const branch = page.getByRole('dialog', { name: 'Narrows' })
  await expect(branch.getByRole('heading', { name: 'Unlock passage' })).toBeVisible()
  await expect(branch.getByRole('button', { name: /Two flags/ })).toBeDisabled()
  if (process.env.VOYAGE_PREVIEW)
    await page.screenshot({ path: testInfo.outputPath('voyage-locked-320.png') })
  await branch.getByRole('button', { name: /Radio 0 \/ 3/ }).click()
  const radio = page.getByRole('dialog', { name: 'Radio' })
  await expect(radio.getByRole('button', { name: /Broken bearing/ })).toBeEnabled()
  await radio.getByRole('button', { name: 'Chart' }).click()
  await expect(voyage.locator('[data-port="Radio"]')).toBeFocused()
  await voyage.locator('[data-port="Radio"]').click()
  await radio.getByRole('button', { name: /Broken bearing/ }).click()
  await expect(page.getByRole('heading', { name: 'Broken bearing' })).toBeVisible()
})
