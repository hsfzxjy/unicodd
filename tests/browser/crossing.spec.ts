import { expect, test, type Page } from '@playwright/test'
import {
  bands,
  buntingInitial,
  buntingMove,
  buntingSolved,
  buntingStages,
  type BuntingSpec,
} from '../../src/crossing/bunting.ts'
import { storyChapters, stages } from '../../src/crossing/stages.ts'
import { hasLogbookCard } from '../../src/crossing/logbookCards.ts'
import { boardKind } from '../../src/crossing/rules.ts'
import { beamRadiance } from '../../src/crossing/light.ts'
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

async function beamAlpha(page: Page) {
  return page.locator('img.beam').evaluate(async (element) => {
    const image = element as HTMLImageElement
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0)
    return context.getImageData(160, 160, 1, 1).data[3]
  })
}

test('the mobile lighthouse beam survives a suspended page and restored viewport', async ({
  browser,
}) => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  try {
    await start(page)
    const beam = page.locator('img.beam')
    const expected = Math.round(beamRadiance(160 / 319, (160 / 319) * 2 - 1) * 255)
    expect(await beamAlpha(page)).toBe(expected)
    const source = await beam.getAttribute('src')
    expect(source).toMatch(/^data:image\/png;base64,/)
    const session = await page.context().newCDPSession(page)
    try {
      for (const width of [360, 390, 320, 390]) {
        await session.send('Page.setWebLifecycleState', { state: 'frozen' })
        await session.send('Page.setWebLifecycleState', { state: 'active' })
        await page.setViewportSize({ width, height: 844 })
        await page.evaluate(() => {
          document.dispatchEvent(new Event('visibilitychange'))
          window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
        })
        await expect(beam).toBeVisible()
        await expect(beam).toHaveAttribute('src', source!)
        expect(await beamAlpha(page)).toBe(expected)
        await expect(page.locator('canvas.beam')).toHaveCount(0)
        await expect
          .poll(() =>
            page.locator('.beam-spot').evaluate((spot) => {
              const target = document.querySelector('.beam-marker.target')!
              const a = spot.getBoundingClientRect(),
                b = target.getBoundingClientRect()
              return Math.abs(a.left + a.width / 2 - b.left)
            }),
          )
          .toBeLessThan(3)
      }
    } finally {
      await session.detach()
    }
    await expect(page.getByRole('heading', { name: 'First light' })).toBeVisible()
  } finally {
    await page.close()
  }
})

test('drag a mark, undo, redo and revisit a solved stop after reload', async ({ page }) => {
  await start(page)
  const spot = page.locator('.beam-spot')
  const marker = page.locator('.beam-marker.target')
  const centerX = (e: Element) => {
    const r = e.getBoundingClientRect()
    return r.left + r.width / 2
  }
  const initialAim = await marker.evaluate(centerX)
  const coast = page.locator('.coast')
  const ferry = page.locator('.ferry')
  const ferryX = () => ferry.evaluate((e) => e.getBoundingClientRect().left)
  // The cover-to-game entrance has its own positional transition.
  await ferry.evaluate(async (e) => {
    await Promise.all(e.getAnimations().map((animation) => animation.finished))
  })
  const initialFerry = await ferryX()
  const initialProgress = await coast.evaluate((e) =>
    getComputedStyle(e).getPropertyValue('--boat-progress'),
  )
  await expect
    .poll(async () => Math.abs((await spot.evaluate(centerX)) - (await marker.evaluate(centerX))))
    .toBeLessThan(3)
  await expect(page.locator('.guiding-light')).not.toHaveCSS('animation-name', 'none')
  await expect(page.locator('img.beam')).toHaveCount(1)
  expect(await beamAlpha(page)).toBe(Math.round(beamRadiance(160 / 319, (160 / 319) * 2 - 1) * 255))
  await expect(page.locator('.lamp-key')).toHaveCount(0)
  await expect(dock(page, 0).locator('.flag')).toHaveCount(0)
  await expect(dock(page, 1).locator('.flag')).toBeVisible()
  await expect(page.locator('.traveller')).toHaveCount(0)
  const source = (await dock(page, 0).boundingBox())!
  const target = (await dock(page, 1).boundingBox())!
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2)
  await page.mouse.down()
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 10 })
  await expect(page.locator('.traveller.held')).toBeVisible()
  const held = (await page.locator('.traveller.held').boundingBox())!
  expect(held.x + held.width / 2).toBeCloseTo(target.x + target.width / 2, 0)
  expect(held.y + held.height * 0.65).toBeCloseTo(target.y + target.height / 2, 0)
  await page.mouse.up()
  await expect(page.locator('.traveller')).toHaveCount(0)
  await expect(dock(page, 1).locator('.reading')).toBeVisible()
  const reward = page.getByRole('dialog', { name: 'New card' })
  await expect(reward).toBeVisible()
  await expect(reward).toHaveCSS('animation-name', 'reward-card-pop')
  await expect(reward).toContainText('U+0301')
  // The reward opens at the solved stop; neither the ferry nor its destination advances.
  await expect(coast).toHaveCSS('--boat-progress', initialProgress)
  expect(Math.abs((await ferryX()) - initialFerry)).toBeLessThan(1)
  await expect(reward.getByRole('button', { name: 'Sail on' })).toBeVisible()
  await reward.getByRole('button', { name: 'Close logbook' }).click()
  const next = page
    .getByRole('group', { name: 'Level navigation' })
    .getByRole('button', { name: 'Next level' })
  await expect(next).toBeVisible()
  await expect(next).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(next).toHaveCSS('box-shadow', 'none')
  await expect(next).toHaveCSS('color', 'rgb(255, 218, 146)')
  const undo = page.getByRole('button', { name: 'Undo' })
  const viewport = page.viewportSize()!
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    expect((await next.boundingBox())!.height).toBe((await undo.boundingBox())!.height)
  }
  await page.setViewportSize(viewport)
  await expect(dock(page, 1)).toBeDisabled()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(next).toBeEnabled()
  await expect(next).not.toHaveClass(/ready-to-sail/)
  await page.getByRole('button', { name: 'Redo' }).click()
  await page.waitForTimeout(500)
  await expect(reward).toBeHidden()
  await expect(coast).toHaveCSS('--boat-progress', initialProgress)
  await next.click()
  await expect(coast).not.toHaveCSS('--boat-progress', initialProgress)
  await expect.poll(ferryX).toBeGreaterThan(initialFerry + 1)
  await expect.poll(() => spot.evaluate(centerX)).toBeGreaterThan(initialAim)
  await expect(dock(page, 0).locator('.tabs .top')).toBeVisible()
  await expect(dock(page, 0).locator('.tabs .top svg')).toHaveCount(0)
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
  await expect(
    page
      .getByRole('group', { name: 'Level navigation' })
      .getByRole('button', { name: 'Next level' }),
  ).toBeVisible()
})

test('chapter entry preserves skipped stages and independently restores a solved sign', async ({
  page,
}) => {
  await page.goto('/crossing.html')
  await page.getByRole('button', { name: 'Voyage' }).click()

  await page.getByRole('button', { name: /The other way/ }).click()
  await page.locator('[data-gap="1"]').click()
  const reward = page.getByRole('dialog', { name: 'New card' })
  await expect(reward).toBeVisible()
  await reward.getByRole('button', { name: 'Close logbook' }).click()
  await expect(
    page
      .getByRole('group', { name: 'Level navigation' })
      .getByRole('button', { name: 'Next level' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Restart' }).click()
  await page.reload()
  await page.getByRole('button', { name: 'Voyage' }).click()
  await expect(page.locator('[data-port="Lights"]')).toContainText('0 / 8')
  await expect(page.locator('[data-port="Signs"]')).toContainText('1 / 6')

  await page.getByRole('button', { name: /Seat twelve/ }).click()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Seat twelve' })).toBeVisible()
  await page.getByRole('button', { name: 'Voyage' }).click()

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

  await expect(page.getByRole('dialog')).toContainText('Lights 1 / 3')
  await expect(page.getByRole('button', { name: /Two flags/ })).toBeDisabled()
  await page.getByRole('button', { name: 'Close voyage' }).click()
  await expect(page.getByRole('button', { name: 'Voyage' })).toBeFocused()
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

  await page.getByRole('button', { name: /Broken bearing/ }).click()
  await expect(page.locator('.radio')).toContainText(cableStages[0].radio)
  const a = page.locator('[data-wire="0"]')
  const b = page.locator('[data-wire="1"]')
  const c = page.locator('[data-wire="2"]')
  const before = await b.locator('.queue bdi').allTextContents()
  await expect(a.locator('.capacity-label')).toHaveText('4 B')
  await expect(b.locator('.capacity-label')).toHaveText('4 B')
  await expect(c.locator('.capacity-label')).toHaveText('8 B')
  await expect(page.locator('.queue .cell.front')).toHaveCount(0)
  for (const wire of [a, b, c]) await expect(wire.locator('.capacity-bar')).toBeHidden()
  await c.click()
  await expect(a.locator('.capacity')).toBeVisible()
  await expect(c.locator('.capacity-bar')).toBeHidden()
  await expect(a.locator('.capacity-label')).toHaveText('3/4 bytes')
  await expect(a.locator('.capacity-bar .occupied')).toHaveAttribute('data-size', '3')
  await expect(a.locator('.capacity-bar .free')).toHaveCount(1)
  await c.click()
  await a.click()
  await expect(a.locator('.capacity-bar')).toBeHidden()
  await expect(b.locator('.capacity')).toBeVisible()
  await expect(c.locator('.capacity')).toBeVisible()
  await expect(a).toHaveCSS('background-color', 'rgb(11, 35, 49)')
  await expect(b).toHaveCSS('background-color', 'rgb(23, 67, 82)')
  await expect(b.locator('.capacity-label')).toHaveText('2/4 bytes')
  await expect(b.locator('.capacity-bar .occupied')).toHaveAttribute('data-size', '2')
  await expect(b.locator('.capacity-bar .occupied bdi')).toHaveText('A')
  await expect(b.locator('.target .projected-match bdi')).toHaveText('A')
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
  for (const wire of [a, b, c]) await expect(wire.locator('.capacity-bar')).toBeHidden()
  await a.click()
  const expected = await b.locator('.queue bdi').allTextContents()
  await b.click()
  expect(await b.locator('.queue bdi').allTextContents()).toEqual(expected)
  await expect(page.locator('.radio')).toContainText(cableStages[0].reply)
  await expect(page.locator('.queue .ghost')).toHaveCount(0)
  for (const wire of [a, b, c]) await expect(wire.locator('.capacity-bar')).toBeHidden()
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

  await page.getByRole('button', { name: /Broken bearing/ }).click()
  for (const stage of cableStages.slice(0, 5)) {
    for (const [from, to] of solveCable(stage.cable!)) {
      await page.locator(`[data-wire="${from}"]`).click()
      await page.locator(`[data-wire="${to}"]`).click()
    }
    if (hasLogbookCard(stage.name)) {
      await page
        .getByRole('dialog', { name: 'New card' })
        .getByRole('button', { name: 'Sail on' })
        .click()
    } else {
      await page
        .getByRole('group', { name: 'Level navigation' })
        .getByRole('button', { name: 'Next level' })
        .click()
    }
  }
  await expect(page.getByRole('heading', { name: 'Double image' })).toBeVisible()
  const a = page.locator('[data-wire="0"]')
  const b = page.locator('[data-wire="1"]')
  const c = page.locator('[data-wire="2"]')
  await a.click()
  await expect(b.locator('.queue bdi')).toHaveText(['\u{1f41f}', '\u00c9'])
  await expect(c.locator('.queue bdi')).toHaveText(['E', '\u25cc\u0301'])
  await expect(b.locator('.queue .ghost bdi')).toHaveText(['\u00c9'])
  await expect(b.locator('.capacity-bar .occupied bdi')).toHaveText(['E', '\u25cc\u0301'])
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
    .toBe(104) // 65% of the 1.6× effects gain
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
    if (process.env.VOYAGE_PREVIEW)
      await page.screenshot({ path: testInfo.outputPath(`voyage-${width}.png`) })
    for (const item of ports) {
      expect(
        await item.evaluate((element) => {
          const heading = element.querySelector('.port-heading')!
          const name = heading.querySelector('strong')!
          const range = document.createRange()
          range.selectNodeContents(name)
          const text = range.getBoundingClientRect()
          const count = heading.querySelector('.count')!.getBoundingClientRect()
          const header = heading.getBoundingClientRect()
          const sameRow = text.top < count.bottom && count.top < text.bottom
          return text.right <= (sameRow ? count.left : header.right) + 1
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
  }
  // On a short viewport only the map scrolls; both outer bars remain in view.
  await page.setViewportSize({ width: 390, height: 568 })
  const overview = voyage.locator('.overview')
  const legend = voyage.locator('.legend')
  const before = (await legend.boundingBox())!
  await overview.evaluate((el) => (el.scrollTop = 170))
  const pinned = await voyage.evaluate((el) => {
    const toolbar = el.querySelector('.chart-toolbar')!.getBoundingClientRect()
    const legend = el.querySelector('.legend')!.getBoundingClientRect()
    const overview = el.querySelector('.overview')!
    const dialog = el.getBoundingClientRect()
    return {
      scroll: overview.scrollTop,
      dialogScroll: el.scrollTop,
      topGap: toolbar.top - dialog.top,
      bottomGap: dialog.bottom - legend.bottom,
    }
  })
  expect(pinned.scroll).toBeGreaterThan(0)
  expect(pinned.dialogScroll).toBe(0)
  expect(pinned.topGap).toBeLessThanOrEqual(2)
  expect(pinned.bottomGap).toBeLessThanOrEqual(2)
  expect((await legend.boundingBox())!.y).toBeCloseTo(before.y, 1)
  await expect(legend).toBeInViewport()
  if (process.env.VOYAGE_PREVIEW)
    await page.screenshot({ path: testInfo.outputPath('voyage-scrolled.png') })
  await overview.evaluate((el) => (el.scrollTop = 0))
  await expect(voyage.locator('[data-port="Narrows"] .requirements')).toBeVisible()
  await expect(voyage.getByRole('button', { name: /Two flags/ })).toBeDisabled()
  await expect(voyage.locator('.stop-node')).toHaveCount(
    storyChapters.reduce((n, ch) => n + ch.stops.length, 0),
  )
  await expect(voyage.getByRole('button', { name: /Broken bearing/ })).toBeEnabled()
  await voyage.getByRole('button', { name: /Broken bearing/ }).click()
  await expect(page.getByRole('heading', { name: 'Broken bearing' })).toBeVisible()
})

test('Bunting aligns both views with one rope and previews the actual resulting groups', async ({
  page,
  browser,
}, testInfo) => {
  // This covers the full flag playthrough, several viewports, and touch input.
  test.setTimeout(180_000)
  function prove(spec: BuntingSpec) {
    const initial = buntingInitial(spec)
    const queue: { board: string[]; steps: [number, number][] }[] = [{ board: initial, steps: [] }]
    const seen = new Set([initial.join('')])
    for (const { board, steps } of queue) {
      if (buntingSolved(spec, board)) return steps
      const { rope, rows } = bands(spec, board)
      for (const line of [rope, ...rows.map((row) => row.pieces)]) {
        const gaps = [...line.map((piece) => piece.start), board.length]
        for (const { id } of line) {
          for (const gap of gaps) {
            const result = buntingMove(spec, board, id, gap)
            if ('error' in result || seen.has(result.board.join(''))) continue
            seen.add(result.board.join(''))
            queue.push({ board: result.board, steps: [...steps, [id, gap]] })
          }
        }
      }
    }
    throw new Error('Bunting is not solvable')
  }
  const saved = {
    chart: JSON.stringify(
      stages.map((stage) => {
        const kind = boardKind(stage)
        return kind === 'lights' ? [stage.docks, stage.routes] : [kind, stage[kind]]
      }),
    ),
    current: stages.indexOf(buntingStages[2]),
    logs: stages.map((stage) => ({
      steps: [],
      cursor: 0,
      // Only the preceding story stops are needed here; the expert stages
      // have index -1 in buntingStages and must not trigger unrelated searches.
      ...(stage.bunting &&
      buntingStages.indexOf(stage) >= 0 &&
      buntingStages.indexOf(stage) < buntingStages.length - 1
        ? { proof: prove(stage.bunting) }
        : {}),
    })),
  }
  await page.addInitScript(
    (data) => localStorage.setItem('unicodd.crossing.v3', JSON.stringify(data)),
    saved,
  )
  await page.goto('/crossing.html')
  async function visit(name: string) {
    await page.getByRole('button', { name: 'Voyage' }).click()

    await page.getByRole('button', { name: new RegExp(name) }).click()
    await expect(page.getByRole('heading', { name })).toBeVisible()
  }
  await expect(page.getByRole('heading', { name: 'Loose ends' })).toBeVisible()
  const board = buntingInitial(buntingStages[2].bunting!)
  const rows = page.locator('.bunting .view')
  const deck = rows.nth(0)
  const bow = rows.nth(1)
  const rope = page.locator('.bunting .rope-axis')
  const rail = rope.locator('.rail')
  const source = deck.locator('[data-flag="100"]')
  const gap = deck.locator('[data-gap="6"]')
  for (const row of [deck, bow]) await expect(row.locator('.targets strong')).toHaveText('Goal')
  await expect(bow.locator('.targets')).toContainText('3 flags')
  await expect(bow.locator('.cropped')).toBeVisible()
  await expect(rope.locator('.axis-caption')).toHaveCount(0)
  await expect(bow.locator('.caption')).toHaveText('Bow')

  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    const top = await deck.boundingBox()
    const mid = await rope.boundingBox()
    const bottom = await bow.boundingBox()
    expect(top!.y + top!.height).toBeLessThan(mid!.y)
    expect(mid!.y + mid!.height).toBeLessThan(bottom!.y)
    const bowFlags = await bow.locator('.hung').boundingBox()
    const bowLabel = await bow.locator('.caption').boundingBox()
    const bowGoal = await bow.locator('.targets').boundingBox()
    expect(bowFlags!.y + bowFlags!.height).toBeLessThanOrEqual(bowGoal!.y)
    expect(bowGoal!.y + bowGoal!.height).toBeLessThan(bowLabel!.y)
    const deckLabel = await deck.locator('.caption').boundingBox()
    const deckGoal = await deck.locator('.targets').boundingBox()
    const deckFlags = await deck.locator('.hung').boundingBox()
    expect(deckLabel!.y + deckLabel!.height).toBeLessThan(deckGoal!.y)
    expect(deckGoal!.y + deckGoal!.height).toBeLessThan(deckFlags!.y)
    const railBox = await rail.boundingBox()
    // Compare the three visible rows after the hoist animation has settled.
    await expect
      .poll(async () => {
        const a = await deck.locator('.pennant').first().boundingBox()
        const b = await rail.boundingBox()
        const c = await bow.locator('.pennant').first().boundingBox()
        const upperGap = b!.y - a!.y - a!.height
        const lowerGap = c!.y - b!.y - b!.height
        return Math.abs(upperGap - lowerGap)
      })
      .toBeLessThanOrEqual(1)

    for (const row of [deck, bow]) {
      const rowBox = await row.locator('.hung').boundingBox()
      expect(Math.abs(rowBox!.x - railBox!.x)).toBeLessThan(1)
      expect(Math.abs(rowBox!.width - railBox!.width)).toBeLessThan(1)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    // The flag art must be complete, present in both the live and gold views,
    // and fit above its country code even at the narrowest viewport.
    await expect(deck.locator('[data-country="MS"] img')).toBeVisible()
    await expect(deck.locator('.targets [data-country="CA"] img')).toBeVisible()
    for (const picture of await page.locator('.bunting .country img:visible').all()) {
      await expect
        .poll(() =>
          picture.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0),
        )
        .toBe(true)
      await expect
        .poll(() =>
          picture.evaluate((node) => {
            const img = node.getBoundingClientRect()
            const label = node.nextElementSibling!.getBoundingClientRect()
            const parent = node.closest('.pennant, .targets > span')!.getBoundingClientRect()
            return (
              img.width >= 15 &&
              img.height >= 12 &&
              img.top >= parent.top - 1 &&
              img.left >= parent.left - 1 &&
              img.right <= parent.right + 1 &&
              img.bottom <= label.top + 1 &&
              label.bottom <= parent.bottom + 1 &&
              Math.abs(img.width / img.height - 4 / 3) < 0.1
            )
          }),
        )
        .toBe(true)
    }
    await expect(bow.locator('[data-country="XU"] img')).toHaveCount(0)
    if (process.env.BUNTING_PREVIEW)
      await page.screenshot({ path: testInfo.outputPath('bunting-' + width + '.png') })
  }
  await page.setViewportSize({ width: 1280, height: 844 })
  await source.click()
  await expect(rail.locator('.related')).toHaveCount(2)
  await expect(bow.locator('.partial')).toHaveCount(1)
  await expect(bow.locator('.related')).toHaveCount(0)
  await expect(bow.locator('[data-gap]')).toHaveCount(0)
  await gap.hover()
  const result = buntingMove(buntingStages[2].bunting!, board, 100, 6)
  expect('board' in result).toBe(true)
  if (!('board' in result)) throw new Error('Expected legal move')
  const next = bands(buntingStages[2].bunting!, result.board)
  const flagText = (text: string) =>
    [...text].map((c) => String.fromCharCode(c.codePointAt(0)! - 0x1f1e6 + 65)).join('')
  for (const [i, row] of next.rows.entries())
    expect(await rows.nth(i).locator('.pennant.ghost .country').allTextContents()).toEqual(
      row.pieces.map((piece) => flagText(piece.text)),
    )
  await expect(rail.locator('.piece.ghost').first()).toHaveText(flagText(result.board[0]))
  if (process.env.BUNTING_PREVIEW)
    await page.screenshot({ path: testInfo.outputPath('bunting-preview.png') })
  await gap.click()
  await expect(page.locator('.bunting .ghost')).toHaveCount(0)
  await expect(rail.locator('.piece').first()).toHaveText(flagText(result.board[0]))
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(rail.locator('.piece').first()).toHaveText(flagText(board[0]))
  await source.focus()
  await source.press('Enter')
  await gap.focus()
  await expect(deck.locator('.pennant.ghost')).toHaveCount(next.rows[0].pieces.length)
  await expect(deck.locator('.pennant.ghost[aria-pressed="true"]')).toHaveCount(0)
  await gap.press('Escape')
  await expect(page.locator('.bunting .ghost')).toHaveCount(0)

  for (const name of ['From the bow', 'Invisible knot', 'Dress ship']) {
    await visit(name)
    await page.setViewportSize({ width: 320, height: 844 })
    await expect(rows).toHaveCount(2)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
    if (process.env.BUNTING_PREVIEW)
      await page.screenshot({ path: testInfo.outputPath(name.replaceAll(' ', '-') + '-320.png') })
    await page.setViewportSize({ width: 1280, height: 844 })
    if (process.env.BUNTING_PREVIEW)
      await page.screenshot({ path: testInfo.outputPath(name.replaceAll(' ', '-') + '-1280.png') })
  }
  const touch = await browser.newContext({ hasTouch: true, viewport: { width: 390, height: 844 } })
  try {
    await touch.addInitScript(
      (data) => localStorage.setItem('unicodd.crossing.v3', JSON.stringify(data)),
      saved,
    )
    const phone = await touch.newPage()
    await phone.goto(page.url())
    await expect(phone.getByRole('heading', { name: 'Loose ends' })).toBeVisible()
    await phone.locator('[data-flag="100"]').tap()
    await expect(phone.locator('[data-flag="100"]')).toHaveAttribute('aria-pressed', 'true')
    await phone.locator('.view:not(.lower) [data-gap="6"]').tap()
    await expect(phone.locator('.rail .piece').first()).toHaveText(flagText(result.board[0]))
    await expect(phone.locator('.bunting .ghost')).toHaveCount(0)
    await phone.getByRole('button', { name: 'Voyage' }).tap()

    await phone.getByRole('button', { name: /Invisible knot/ }).tap()
    const loose = phone.locator('[data-piece="0"]')
    await loose.tap()
    await expect(loose).toHaveAttribute('aria-pressed', 'true')
    await phone.locator('.rail [data-gap="2"]').tap()
    await expect(loose).toHaveAttribute('aria-pressed', 'false')
    await expect(phone.getByRole('button', { name: 'Undo' })).toBeEnabled()
  } finally {
    await touch.close()
  }
})

test('UNICODD title screen presents the named ferry and story consistently', async ({
  page,
}, testInfo) => {
  await page.goto('/')
  const cover = page.locator('.cover')
  const name = page.locator('.ferry-name')
  await expect(cover.getByRole('heading', { name: 'UNICODD' })).toBeVisible()
  await expect(cover.locator('.cover-subtitle')).toHaveText('The Night Crossing')
  const profile = cover.getByRole('link', { name: 'By hsfzxjy' })
  const source = cover.getByRole('link', { name: 'Project on GitHub' })
  await expect(profile).toHaveAttribute('href', 'https://github.com/hsfzxjy')
  await expect(source).toHaveAttribute('href', 'https://github.com/hsfzxjy/unicodd')
  for (const link of [profile, source]) {
    await expect(link).toBeVisible()
    await expect(link).toHaveAttribute('target', '_blank')
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  }
  await expect(cover.locator('.cover-verse span')).toHaveText([
    'Last watch in the lighthouse.',
    'Last crossing for your sister Nell.',
    'No channel lights remain in sight.',
    'Guide UNICODD through the night.',
  ])
  await expect(name).toHaveText('UNICODD')
  await expect(page.locator('.guiding-light')).toHaveClass(/ready/)
  const arrival = await page.locator('.guiding-light').evaluate((guide) => {
    const ray = guide.querySelector('.light-ray')!
    const beam = guide.querySelector('.beam')!
    const spot = guide.querySelector('.beam-spot')!
    const [beamAnimation] = beam.getAnimations()
    const [spotAnimation] = spot.getAnimations()
    beamAnimation.pause()
    spotAnimation.pause()
    const sample = (time: number) => {
      beamAnimation.currentTime = time
      spotAnimation.currentTime = time
      return {
        angle: getComputedStyle(ray).transform,
        maskPosition: getComputedStyle(beam).maskPosition,
        maskImage: getComputedStyle(beam).maskImage,
        clip: getComputedStyle(beam).clipPath,
        reflection: getComputedStyle(spot).opacity,
      }
    }
    return { start: sample(0), middle: sample(600), contact: sample(800), end: sample(1200) }
  })
  expect(arrival.start.maskPosition).toContain('100%')
  expect(arrival.middle.maskPosition).not.toBe(arrival.start.maskPosition)
  expect(arrival.end.maskPosition).not.toBe(arrival.middle.maskPosition)
  expect(arrival.middle.maskImage).toContain('linear-gradient')
  expect(arrival.middle.clip).toBe('none')
  expect(arrival.start.angle).toBe(arrival.middle.angle)
  expect(arrival.middle.angle).toBe(arrival.end.angle)
  expect(arrival.start.reflection).toBe('0')
  expect(arrival.middle.reflection).toBe('0')
  expect(Number(arrival.contact.reflection)).toBeGreaterThan(0)
  expect(Number(arrival.contact.reflection)).toBeLessThan(1)
  expect(arrival.end.reflection).toBe('1')
  await expect(page.locator('.guiding-light')).toHaveCSS('animation-name', 'none')
  await expect(page.locator('.panorama')).toHaveCSS('mask-image', /linear-gradient/)
  await expect(page.locator('.water')).toHaveCSS('mask-image', /linear-gradient/)
  if (process.env.COVER_PREVIEW) {
    await page.locator('.guiding-light').evaluate((guide) => {
      guide.querySelector('.beam')!.getAnimations()[0].currentTime = 600
      guide.querySelector('.beam-spot')!.getAnimations()[0].currentTime = 600
    })
    await page.screenshot({ path: testInfo.outputPath('cover-light-midway.png') })
    await page.locator('.guiding-light').evaluate((guide) => {
      guide.querySelector('.beam')!.getAnimations()[0].currentTime = 800
      guide.querySelector('.beam-spot')!.getAnimations()[0].currentTime = 800
    })
    await page.screenshot({ path: testInfo.outputPath('cover-light-contact.png') })
    await page.locator('.guiding-light').evaluate((guide) => {
      guide.querySelector('.beam')!.getAnimations()[0].currentTime = 1200
      guide.querySelector('.beam-spot')!.getAnimations()[0].currentTime = 1200
    })
  }
  await expect(page.locator('.ferry-reflection .reflection-ripples path')).toHaveCount(58)
  await expect(page.locator('.tower-reflection .reflection-ripples path')).toHaveCount(31)
  await expect(page.locator('.mountain-reflection use')).toHaveCount(2)
  await expect(page.locator('.shore-reflection .reflection-ripples path')).toHaveCount(82)
  await expect(page.locator('.ferry-reflection .reflection-ripples')).not.toHaveCSS(
    'animation-name',
    'none',
  )
  for (const [width, height] of [
    [1280, 844],
    [2048, 982],
    [390, 844],
    [320, 568],
    [844, 430],
  ]) {
    await page.setViewportSize({ width, height })
    await expect(name).toBeVisible()
    const ship = await page.locator('.ferry').boundingBox()
    const lettering = await name.boundingBox()
    const title = await cover.getByRole('heading').boundingBox()
    expect(ship!.x).toBeGreaterThanOrEqual(0)
    expect(ship!.x + ship!.width).toBeLessThanOrEqual(width + 1)
    expect(lettering!.height).toBeGreaterThanOrEqual(11)
    expect(lettering!.y).toBeLessThan(title!.y)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    const entry = cover.getByRole('button', { name: 'Take the watch' })
    await expect(entry).toBeVisible()
    const entryBox = await entry.boundingBox()
    expect(entryBox!.y + entryBox!.height).toBeLessThanOrEqual(height)
    const linkBox = await cover.locator('.cover-links').boundingBox()
    expect(linkBox!.y + linkBox!.height).toBeLessThanOrEqual(height)
    if (process.env.COVER_PREVIEW)
      await page.screenshot({
        path: testInfo.outputPath('cover-' + width + '.png'),
        fullPage: true,
      })
  }
  await page.setViewportSize({ width: 1280, height: 844 })
  await cover.getByRole('button', { name: 'Take the watch' }).click()
  await expect(page.getByRole('heading', { name: 'First light' })).toBeVisible()
  await expect(page.locator('.radio')).toContainText('UNICODD calling')
  await expect(name).toHaveText('UNICODD')
  await expect(name).toBeVisible()
  await expect(page.locator('.brand')).toContainText('UNICODD')
  if (process.env.COVER_PREVIEW)
    await page.screenshot({ path: testInfo.outputPath('play-1280.png') })
  await page.setViewportSize({ width: 320, height: 568 })
  await expect(name).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  if (process.env.COVER_PREVIEW)
    await page.screenshot({ path: testInfo.outputPath('play-320.png'), fullPage: true })
})

test('Logbook opens a chapter-grouped thumbnail gallery and returns to the chosen card', async ({
  page,
}) => {
  const firstRadio = stages.indexOf(cableStages[0])
  const proofs = new Map<number, [number, number][]>([
    [0, [[0, 1]]],
    [
      1,
      [
        [0, 2],
        [1, 0],
        [2, 1],
      ],
    ],
    [firstRadio, [[0, 1]]],
  ])
  const saved = {
    chart: JSON.stringify(
      stages.map((stage) => {
        const kind = boardKind(stage)
        return kind === 'lights' ? [stage.docks, stage.routes] : [kind, stage[kind]]
      }),
    ),
    current: -1,
    logs: stages.map((_, i) => {
      const proof = proofs.get(i)
      return proof ? { steps: proof, cursor: proof.length, proof } : { steps: [], cursor: 0 }
    }),
  }
  await page.addInitScript(
    (data) => localStorage.setItem('unicodd.crossing.v3', JSON.stringify(data)),
    saved,
  )
  await page.goto('/')
  await page.getByRole('button', { name: 'Logbook' }).click()
  const dialog = page.getByRole('dialog', { name: 'Logbook' })
  const gallery = dialog.locator('.book-gallery')
  await expect(gallery).toBeVisible()
  await expect(gallery.locator('[data-chapter]')).toHaveCount(2)
  await expect(gallery.locator('[data-chapter="Lights"] .thumbnail')).toHaveCount(1)
  await expect(gallery.locator('[data-chapter="Radio"] .thumbnail')).toHaveCount(1)
  await expect(gallery.locator('.thumbnail .plate.compact')).toHaveCount(2)
  await expect(dialog.locator('.count')).toHaveText('2 / 27')
  await expect(gallery.locator('[data-chapter="Lights"] h3')).toContainText('1 / 3')
  await expect(gallery.locator('[data-card="1"]')).toHaveCount(0)
  for (const [width, height] of [
    [1280, 844],
    [390, 844],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height })
    expect(await gallery.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
    expect(
      await gallery.evaluate(
        (el) =>
          getComputedStyle(el.querySelector('.leaves')!).gridTemplateColumns.split(' ').length,
      ),
    ).toBe(width > 850 ? 4 : 2)
  }
  const chosen = gallery.getByRole('button', { name: 'Broken bearing' })
  await chosen.click()
  await expect(dialog.locator('article.page')).toContainText('Broken bearing')
  await expect(dialog.locator('article.page .plate')).not.toHaveClass(/compact/)
  await dialog.getByRole('button', { name: 'Index' }).click()
  await expect(chosen).toBeFocused()
  await expect(gallery).toBeVisible()
  await dialog.getByRole('button', { name: 'Close logbook' }).click()
  await page.getByRole('button', { name: 'Logbook' }).click()
  await expect(gallery).toBeVisible()
})

for (const viewport of [
  { width: 2048, height: 982 },
  { width: 390, height: 844 },
  { width: 360, height: 740 },
  { width: 320, height: 568 },
]) {
  test(`gameplay panorama and layout fit ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    test.setTimeout(120_000)
    test.skip(!!process.env.PLAYWRIGHT_TEST_PREVIEW, 'Development-only navigation')
    await page.goto('/')
    await page.setViewportSize(viewport)
    let first: { panorama: number; tower: number } | undefined
    // Audit every phone board, including Lights 2 and 3, formerly on opposite
    // sides of the compact threshold. Keep desktop coverage representative.
    const stops =
      viewport.width <= 500
        ? Array.from({ length: stages.length + 1 }, (_, i) => i)
        : [1, 2, 7, 8, 15, 21, 27, 33, 41, 44, stages.length]
    for (const stop of stops) {
      await page.evaluate(
        (n) => sessionStorage.setItem('unicodd.crossing.dev-preview', String(n)),
        stop,
      )
      await page.reload()
      await expect(page.locator('.guiding-light')).toHaveClass(/ready/)
      const geometry = await page.locator('.sea').evaluate((sea) => {
        const panorama = sea.querySelector('.panorama')!.getBoundingClientRect()
        const tower = sea.querySelector('.tower')!.getBoundingClientRect()
        const water = sea.querySelector('.water')!.getBoundingClientRect()
        return {
          panorama: panorama.height,
          tower: tower.height,
          padding: parseFloat(getComputedStyle(sea).paddingTop),
          waterTop: water.top - panorama.top,
          scrollWidth: document.documentElement.scrollWidth,
          scrollHeight: document.documentElement.scrollHeight,
        }
      })
      if (stop < stages.length) {
        const toolbar = page.getByRole('group', { name: 'Level controls' })
        await expect(toolbar.getByRole('button', { name: 'Undo' })).toBeVisible()
        const bounds = (await toolbar.boundingBox())!
        const radio = (await page.locator('.radio').boundingBox())!
        expect(bounds.y).toBeGreaterThanOrEqual(radio.y + radio.height - 1)
        expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height + 1)
      }
      if (viewport.width <= 500) {
        const label = `${viewport.width}x${viewport.height}, stop ${stop}: ${stages[stop]?.name ?? 'Daybreak'}`
        expect(geometry.scrollHeight, label).toBeLessThanOrEqual(viewport.height + 2)
        expect(geometry.scrollWidth, label).toBeLessThanOrEqual(viewport.width + 1)
      }
      expect(geometry.padding).toBeCloseTo(geometry.panorama, 0)
      expect(geometry.waterTop).toBeCloseTo(geometry.panorama, 0)
      if (first) {
        expect(geometry.panorama).toBeCloseTo(first.panorama, 1)
        expect(geometry.tower).toBeCloseTo(first.tower, 1)
      } else {
        first = geometry
      }
    }
  })
}

test('guiding light shrinks while keeping a fixed water gap throughout the voyage', async ({
  page,
}) => {
  test.skip(!!process.env.PLAYWRIGHT_TEST_PREVIEW, 'Development-only navigation')
  await page.goto('/')
  for (const width of [1600, 390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    let firstGap: number | undefined
    let previous: { width: number; bow: number } | undefined
    for (const stop of [0, 12, 30, stages.length - 1]) {
      await page.evaluate(
        (n) => sessionStorage.setItem('unicodd.crossing.dev-preview', String(n)),
        stop,
      )
      await page.reload()
      await expect(page.locator('.beam-spot')).toBeVisible()
      if (stop >= 12) {
        await expect(page.locator('.trawler-reflection')).toHaveCount(2)
        await expect(page.locator('.trawler-reflection path')).toHaveCount(44)
      }
      // Freeze the small sway at the same point; it is intentionally independent of progress.
      await page.locator('.guiding-light').evaluate((guide) => {
        for (const animation of guide.getAnimations()) {
          animation.pause()
          animation.currentTime = 1700
        }
      })
      // On mounting, the ray animates to the calculated target.
      await expect
        .poll(() =>
          page.locator('.panorama').evaluate((p) => {
            const spot = p.querySelector('.beam-spot')!.getBoundingClientRect()
            const target = p.querySelector('.beam-marker.target')!.getBoundingClientRect()
            return Math.abs(spot.left + spot.width / 2 - target.left)
          }),
        )
        .toBeLessThan(2)
      const geometry = await page.locator('.panorama').evaluate((p) => {
        const ferry = p.querySelector('.ferry')!.getBoundingClientRect()
        const spot = p.querySelector('.beam-spot')!
        const r = spot.getBoundingClientRect()
        return {
          gap: r.left + r.width / 2 - ferry.right - parseFloat(getComputedStyle(spot).width) * 0.42,
          width: parseFloat(getComputedStyle(spot).width),
          bow: ferry.right,
          edge: r.right,
          screen: p.getBoundingClientRect().right,
        }
      })
      expect(geometry.gap).toBeGreaterThan(5)
      expect(geometry.edge).toBeLessThanOrEqual(geometry.screen + 2)
      if (firstGap === undefined) firstGap = geometry.gap
      expect(Math.abs(geometry.gap - firstGap)).toBeLessThan(3)
      if (previous) {
        expect(geometry.width).toBeLessThan(previous.width)
        expect(geometry.bow).toBeGreaterThan(previous.bow)
      }
      previous = geometry
    }
  }
})

test('dev preview unlocks every stop and Daybreak without altering the regular save', async ({
  page,
}) => {
  test.skip(!!process.env.PLAYWRIGHT_TEST_PREVIEW, 'Development-only switch')
  await start(page)
  const regularSave = await page.evaluate(() => localStorage.getItem('unicodd.crossing.v3'))
  expect(regularSave).not.toBeNull()
  await page.getByRole('button', { name: 'Settings' }).click()
  const unlock = page.getByRole('switch', { name: 'Unlock all stops (dev)' })
  await expect(unlock).toHaveAttribute('aria-checked', 'false')
  await unlock.click()
  await expect(unlock).toHaveAttribute('aria-checked', 'true')
  await page.getByRole('button', { name: 'Done' }).click()

  await page.getByRole('button', { name: 'Voyage' }).click()
  const chart = page.getByRole('dialog', { name: 'Voyage' })
  for (const name of [
    'Lights',
    'Radio',
    'Bunting',
    'Signs',
    'Print',
    'Fleet',
    'Narrows',
    'Registry',
  ]) {
    const stops = chart.locator('[data-port="' + name + '"] .stop-node')
    expect(await stops.count()).toBeGreaterThan(0)
    await expect(chart.locator('[data-port="' + name + '"] .stop-node:disabled')).toHaveCount(0)
  }
  await expect(chart.getByRole('button', { name: 'Daybreak' })).toBeEnabled()
  await chart.getByRole('button', { name: 'Expert', exact: true }).click()
  await expect(chart.locator('[data-route="expert"]')).toHaveCount(8)
  await expect(chart.locator('.stop-node')).toHaveCount(24)
  await expect(chart.locator('.stop-node:disabled')).toHaveCount(0)
  await chart.getByRole('button', { name: 'Expert', exact: true }).click()

  await page.getByRole('button', { name: /Crosswind/ }).click()
  await expect(page.getByRole('heading', { name: 'Crosswind' })).toBeVisible()

  // Solving a normally locked stop is only a preview achievement.
  for (const [from, to] of [
    [0, 2],
    [1, 0],
    [2, 1],
  ]) {
    await dock(page, from).click()
    await dock(page, to).click()
  }
  await expect(
    page
      .getByRole('group', { name: 'Level navigation' })
      .getByRole('button', { name: 'Next level' }),
  ).toBeVisible()
  await page.waitForTimeout(500)
  await expect(page.getByRole('dialog', { name: 'New card' })).toBeHidden()
  await expect(page.getByRole('button', { name: 'Read card' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Logbook' }).click()
  await expect(page.locator('.thumbnail')).toHaveCount(0)
  await page.getByRole('button', { name: 'Close logbook' }).click()
  expect(await page.evaluate(() => localStorage.getItem('unicodd.crossing.v3'))).toBe(regularSave)

  // Reload restores only the preview's location, not its temporary achievements.
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Crosswind' })).toBeVisible()
  await page.getByRole('button', { name: 'Voyage' }).click()
  await page.getByRole('button', { name: 'Daybreak' }).click()
  await expect(page.getByRole('heading', { name: 'Daybreak' })).toBeVisible()
  await expect(page.locator('.torches')).toHaveCount(0)
  await expect(page.locator('.guiding-light')).toHaveCSS('opacity', '0')
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(unlock).toHaveAttribute('aria-checked', 'true')
  await unlock.click()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByRole('heading', { name: 'First light' })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('unicodd.crossing.v3'))).toBe(regularSave)
  await page.getByRole('button', { name: 'Voyage' }).click()

  await expect(page.getByRole('button', { name: /Crosswind/ })).toBeDisabled()
})

test('production ignores the developer preview setting', async ({ page }) => {
  test.skip(!process.env.PLAYWRIGHT_TEST_PREVIEW, 'Production-build check')
  await page.addInitScript(() => sessionStorage.setItem('unicodd.crossing.dev-preview', '47'))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'UNICODD', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByRole('switch', { name: 'Unlock all stops (dev)' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Done' }).click()
  await page.getByRole('button', { name: 'Voyage' }).click()
  await expect(page.getByRole('button', { name: 'Daybreak' })).toHaveCount(0)

  await expect(page.getByRole('button', { name: /Crosswind/ })).toBeDisabled()
})

test('illustrated rules are readable on phones for each mechanic', async ({ page }, testInfo) => {
  test.skip(!!process.env.PLAYWRIGHT_TEST_PREVIEW, 'Development-only navigation')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Take the watch' })).toBeVisible()
  const representatives = new Map<string, number>()
  for (const [i, stage] of stages.entries()) {
    const kind = boardKind(stage)
    const key = stage.mirror?.kind ?? kind
    if (!representatives.has(key)) representatives.set(key, i)
    if (stage.bunting?.flagsOnly) representatives.set('dual-flag', i)
    if (stage.bunting?.views.some((view) => view.unit === 'utf16')) representatives.set('camera', i)
    if (stage.cable?.lines.some((gate) => gate.form)) representatives.set('narrows', i)
    if (stage.fleet?.stamps?.length) representatives.set('registry', i)
    if (kind === 'lights' && stage.docks.some((dock) => dock.kind === 'press'))
      representatives.set('press', i)
  }
  for (const [key, stop] of representatives) {
    await page.evaluate(
      (i) => sessionStorage.setItem('unicodd.crossing.dev-preview', String(i)),
      stop,
    )
    await page.reload()
    await page.getByRole('button', { name: 'Rules', exact: true }).click()
    const rules = page.getByRole('dialog', { name: /Rules/ })
    await expect(rules).toBeVisible()
    await expect(rules.locator('.rule-example').first()).toBeVisible()
    expect(await rules.locator('.rule-sample').count()).toBeGreaterThan(2)
    expect(
      await rules
        .locator('p')
        .evaluateAll((nodes) => nodes.every((n) => (n.textContent?.length ?? 0) < 100)),
    ).toBe(true)
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 })
      expect(await rules.evaluate((e) => e.scrollWidth <= e.clientWidth + 1), key).toBe(true)
      await expect(rules.getByRole('button', { name: 'Close rules' })).toBeInViewport()
    }
    await page.setViewportSize({ width: 390, height: 844 })
    if (['lights', 'cable', 'dual-flag', 'direction'].includes(key))
      await page.screenshot({ path: testInfo.outputPath('rules-' + key + '.png') })
    await rules.getByRole('button', { name: 'Close rules' }).click()
    await expect(rules).toBeHidden()
  }
})

test('a practice stop earns no card but unlocks the next level after reload', async ({ page }) => {
  await start(page)
  await dock(page, 0).click()
  await dock(page, 1).click()
  await page
    .getByRole('dialog', { name: 'New card' })
    .getByRole('button', { name: 'Sail on' })
    .click()
  for (const [from, to] of [
    [0, 2],
    [1, 0],
    [2, 1],
  ]) {
    await dock(page, from).click()
    await dock(page, to).click()
  }
  await expect(
    page
      .getByRole('group', { name: 'Level navigation' })
      .getByRole('button', { name: 'Next level' }),
  ).toBeVisible()
  await page.waitForTimeout(550)
  await expect(page.getByRole('dialog', { name: 'New card' })).toBeHidden()
  await expect(page.locator('.earned')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Logbook' })).toHaveAttribute('title', /1 card$/)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Crosswind' })).toBeVisible()
  await page.getByRole('button', { name: 'Voyage' }).click()
  await expect(page.getByRole('button', { name: /Lights 3 .* Twins .* Available/ })).toBeEnabled()
  await page.getByRole('button', { name: /Lights 3 .* Twins .* Available/ }).click()
  await page.getByRole('button', { name: 'Logbook' }).click()
  await expect(page.locator('.thumbnail')).toHaveCount(1)
  await expect(page.locator('.thumbnail')).toHaveAttribute('data-card', '0')
  await expect(page.getByRole('dialog', { name: 'Logbook' }).locator('.count')).toHaveText('1 / 27')
})

test('Expert stays a separate optional tab in the Voyage map on a short phone', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await start(page)
  await page.getByRole('button', { name: 'Voyage' }).click()
  const voyage = page.getByRole('dialog', { name: 'Voyage' })
  const tab = voyage.getByRole('button', { name: 'Expert', exact: true })
  await expect(voyage.locator('.summary')).toHaveText('0 / 47')
  await tab.click()
  await expect(tab).toHaveAttribute('aria-pressed', 'true')
  await expect(voyage.locator('.summary')).toHaveText('0 / 24')
  await expect(voyage.locator('[data-route="expert"]')).toHaveCount(8)
  await expect(voyage.locator('.stop-node:disabled')).toHaveCount(24)
  await expect(voyage.locator('.legend')).toBeInViewport()
  expect(
    await voyage.locator('.overview').evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
  ).toBe(true)
  if (process.env.VOYAGE_PREVIEW)
    await page.screenshot({ path: testInfo.outputPath('expert-mobile.png') })
  await tab.click()
  await expect(voyage.locator('.summary')).toHaveText('0 / 47')
  await expect(voyage.locator('[data-route="main"]')).toHaveCount(6)
})

test('GitHub profile and project remain accessible in the game header', async ({
  page,
}, testInfo) => {
  await start(page)
  const nav = page.locator('header').getByRole('navigation', { name: 'GitHub links' })
  const profile = nav.getByRole('link', { name: 'By hsfzxjy' })
  const source = nav.getByRole('link', { name: 'Project on GitHub' })
  await expect(profile).toHaveAttribute('href', 'https://github.com/hsfzxjy')
  await expect(source).toHaveAttribute('href', 'https://github.com/hsfzxjy/unicodd')
  for (const link of [profile, source]) {
    await expect(link).toHaveAttribute('target', '_blank')
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  }
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport)
    for (const link of [profile, source]) await expect(link).toBeInViewport()
    await expect(page.getByRole('button', { name: 'Voyage' })).toBeInViewport()
    expect(
      await page.locator('header').evaluate((e) => {
        const nav = e.querySelector('.brand')!.getBoundingClientRect()
        const tools = e.querySelector('.tools')!.getBoundingClientRect()
        return nav.right <= tools.left && nav.left >= 0 && tools.right <= innerWidth
      }),
    ).toBe(true)
    await page.screenshot({ path: testInfo.outputPath('github-header-' + viewport.width + '.png') })
  }
})

test('mobile header uses equally sized icon-only controls, desktop retains labels', async ({
  page,
}) => {
  await start(page)
  const tools = page.locator('header .tools')
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport)
    const buttons = tools.getByRole('button')
    await expect(buttons).toHaveCount(4)
    await expect(tools.locator('button > span:visible')).toHaveCount(0)
    for (const name of ['Settings', 'Logbook', 'Postcards', 'Voyage']) {
      const button = tools.getByRole('button', { name })
      await expect(button).toBeInViewport()
      const { width, height } = (await button.boundingBox())!
      expect(width).toBe(viewport.width <= 355 ? 38 : 42)
      expect(height).toBeGreaterThanOrEqual(42)
    }
  }
  await tools.getByRole('button', { name: 'Voyage' }).click()
  await expect(page.getByRole('dialog', { name: 'Voyage' })).toBeVisible()
  await page.getByRole('button', { name: 'Close voyage' }).click()
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(tools.locator('button > span:visible')).toHaveText([
    'Logbook',
    'Postcards',
    'Voyage',
  ])
})

test('Voyage returns to the cover without losing completed or in-progress stops', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await start(page)
  await dock(page, 0).click()
  await dock(page, 1).click()
  await page
    .getByRole('dialog', { name: 'New card' })
    .getByRole('button', { name: 'Sail on' })
    .click()
  await expect(page.getByRole('heading', { name: 'Crosswind' })).toBeVisible()
  await dock(page, 0).click()
  await dock(page, 2).click()
  const logs = await page.evaluate(
    () => JSON.parse(localStorage.getItem('unicodd.crossing.v3')!).logs,
  )
  await page.getByRole('button', { name: 'Voyage' }).click()
  const voyage = page.getByRole('dialog', { name: 'Voyage' })
  await expect(voyage.getByRole('button', { name: 'Cover', exact: true })).toBeInViewport()
  await voyage.getByRole('button', { name: 'Cover', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'UNICODD', exact: true })).toBeVisible()
  await expect(voyage).toBeHidden()
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('unicodd.crossing.v3')!).logs),
  ).toEqual(logs)
  await page.getByRole('button', { name: 'Take the watch' }).click()
  await expect(page.getByRole('heading', { name: 'Crosswind' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeEnabled()
  await page.getByRole('button', { name: 'Voyage' }).click()
  await voyage.getByRole('button', { name: 'Cover', exact: true }).click()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'UNICODD', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Voyage' }).click()
  await expect(voyage.getByRole('button', { name: 'Cover', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(voyage.getByRole('button', { name: /First light.*Completed/ })).toBeEnabled()
  await voyage.getByRole('button', { name: 'Close voyage' }).click()
  await page.getByRole('button', { name: 'Take the watch' }).click()
  await expect(page.getByRole('heading', { name: 'Crosswind' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeEnabled()
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('unicodd.crossing.v3')!).logs),
  ).toEqual(logs)
})

test('Nell and the dialogue share the same first-line baseline', async ({ page }) => {
  await start(page)
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 360, height: 740 },
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport)
    const delta = await page.locator('.radio').evaluate((el) => {
      const speaker = el.querySelector('.speaker')!
      const name = [...speaker.childNodes].find(
        (n) => n.nodeType === Node.TEXT_NODE && n.textContent?.includes('Nell'),
      )!
      const message = el.querySelector('span:not(.speaker)')!.firstChild!
      const range = document.createRange()
      range.selectNodeContents(name)
      const nameY = range.getBoundingClientRect().top
      range.selectNodeContents(message)
      const messageY = range.getClientRects()[0].top
      return Math.abs(nameY - messageY)
    })
    expect(delta, viewport.width + 'px').toBeLessThanOrEqual(1)
  }
})

test('direct routes bypass intermediate docks visibly without changing legal moves', async ({
  page,
}) => {
  test.skip(!!process.env.PLAYWRIGHT_TEST_PREVIEW, 'Development-only navigation')
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Take the watch' })).toBeVisible()
  for (const name of ['Borrowed Lamp', 'Double Lock']) {
    const index = stages.findIndex((s) => s.name === name)
    await page.evaluate(
      (i) => sessionStorage.setItem('unicodd.crossing.dev-preview', String(i)),
      index,
    )
    await page.reload()
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
    const bypass = page.locator('[data-route="6-5"] path')
    await expect(bypass).toHaveClass('bypass')
    const midpoint = await bypass.evaluate(
      (e: SVGPathElement) => e.getPointAtLength(e.getTotalLength() / 2).x,
    )
    expect(midpoint).toBeGreaterThan(110)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  }
  const removed = stages.findIndex((s) => s.name === 'Undertow')
  await page.evaluate(
    (i) => sessionStorage.setItem('unicodd.crossing.dev-preview', String(i)),
    removed,
  )
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Undertow', exact: true })).toBeVisible()
  await expect(page.locator('[data-route="6-5"]')).toHaveCount(0)
  const index = stages.findIndex((s) => s.name === 'Double Lock')
  await page.evaluate(
    (i) => sessionStorage.setItem('unicodd.crossing.dev-preview', String(i)),
    index,
  )
  await page.reload()
  await dock(page, 5).click()
  const direct = page.locator('[data-route="6-5"]')
  await expect(direct).toHaveClass('open')
  await expect(page.locator('[data-route="4-5"]')).toHaveClass('open')
  await dock(page, 6).click()
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeEnabled()
})

test('level arrows stay in the title, respect unlocking, and preserve each board', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await start(page)
  const navigation = page.getByRole('group', { name: 'Level navigation' })
  const previous = navigation.getByRole('button', { name: 'Previous level' })
  const next = navigation.getByRole('button', { name: 'Next level' })
  const controls = page.getByRole('group', { name: 'Level controls' })
  await expect(previous).toBeDisabled()
  await expect(next).toBeDisabled()
  await expect(controls.getByRole('button')).toHaveCount(4)
  const firstX = (await next.boundingBox())!.x
  await dock(page, 0).click()
  await dock(page, 1).click()
  const reward = page.getByRole('dialog', { name: 'New card' })
  await reward.getByRole('button', { name: 'Close logbook' }).click()
  await expect(next).toBeEnabled()
  await expect(next).toHaveClass(/ready-to-sail/)
  await next.click()
  await expect(page.getByRole('heading', { name: 'Crosswind' })).toBeVisible()
  await expect(previous).toBeEnabled()
  await expect(next).toBeDisabled()
  expect((await next.boundingBox())!.x).toBe(firstX)
  await dock(page, 0).click()
  await dock(page, 2).click()
  await previous.click()
  await expect(page.getByRole('heading', { name: 'First light' })).toBeVisible()
  await expect(next).toBeEnabled()
  await next.click()
  await expect(page.getByRole('heading', { name: 'Crosswind' })).toBeVisible()
  await expect(controls.getByRole('button', { name: 'Undo' })).toBeEnabled()
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 })
    await expect(previous).toBeInViewport()
    await expect(next).toBeInViewport()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
})

test('short viewport keeps the panorama and controls fixed while the puzzle can scroll', async ({
  page,
}) => {
  test.skip(!!process.env.PLAYWRIGHT_TEST_PREVIEW, 'Development-only navigation')
  await page.setViewportSize({ width: 320, height: 480 })
  await start(page)
  const panorama = page.locator('.panorama')
  const original = (await panorama.boundingBox())!.height
  const board = page.getByRole('region', { name: 'Puzzle board' })
  const controls = page.getByRole('group', { name: 'Level controls' })
  const index = stages.findIndex((s) => s.name === 'Dress ship')
  await page.evaluate(
    (n) => sessionStorage.setItem('unicodd.crossing.dev-preview', String(n)),
    index,
  )
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Dress ship' })).toBeVisible()
  expect((await panorama.boundingBox())!.height).toBeCloseTo(original, 1)
  await expect(controls.getByRole('button', { name: 'Restart' })).toBeInViewport()
  expect(await board.evaluate((e) => e.scrollHeight > e.clientHeight)).toBe(true)
  await board.evaluate((e) => (e.scrollTop = e.scrollHeight))
  expect(await board.evaluate((e) => e.scrollTop)).toBeGreaterThan(0)
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  await expect(controls.getByRole('button', { name: 'Restart' })).toBeInViewport()
  await page.setViewportSize({ width: 844, height: 390 })
  const landscape = (await panorama.boundingBox())!.height
  await expect(controls.getByRole('button', { name: 'Restart' })).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(390)
  await page.getByRole('button', { name: 'Previous level' }).click()
  await expect(
    page.getByRole('heading', { name: stages[index - 1].name, exact: true }),
  ).toBeVisible()
  expect((await panorama.boundingBox())!.height).toBeCloseTo(landscape, 1)
  expect(await board.evaluate((e) => e.scrollTop)).toBe(0)
})

test('the compact lamp feedback does not move the target across viewport sizes', async ({
  page,
}) => {
  await start(page)
  const source = dock(page, 0)
  const target = dock(page, 1)
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 360, height: 640 },
    { width: 390, height: 720 },
    { width: 1366, height: 650 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(viewport)
    const before = (await target.boundingBox())!
    await source.click()
    await expect(page.getByText(/Carrying.*acute/)).toBeVisible()
    const after = (await target.boundingBox())!
    expect(Math.abs(after.y - before.y)).toBeLessThan(0.5)
    expect(Math.abs(after.x - before.x)).toBeLessThan(0.5)
    await page.keyboard.press('Escape')
    await expect(page.getByText(/Carrying.*acute/)).toHaveCount(0)
  }
})

test('stop names stay centred independently of the chapter count', async ({ page }) => {
  test.skip(!!process.env.PLAYWRIGHT_TEST_PREVIEW, 'Development-only navigation')
  await start(page)
  for (const name of ['Wrong shore', 'The Last Register', 'First light']) {
    const index = stages.findIndex((stage) => stage.name === name)
    expect(index).toBeGreaterThanOrEqual(0)
    await page.evaluate(
      (n) => sessionStorage.setItem('unicodd.crossing.dev-preview', String(n)),
      index,
    )
    await page.reload()
    const title = page.getByRole('heading', { name, exact: true })
    await expect(title).toBeVisible()
    for (const [width, height] of [
      [1366, 650],
      [1024, 900],
      [621, 820],
      [390, 720],
      [320, 568],
      [844, 390],
    ]) {
      await page.setViewportSize({ width, height })
      const measured = await title.evaluate((h) => {
        const nav = h.closest('.level-navigation')!.getBoundingClientRect()
        const meta = h.previousElementSibling!.getBoundingClientRect()
        const text = document.createRange()
        text.selectNodeContents(h)
        const r = text.getBoundingClientRect()
        const intersects =
          r.left < meta.right && r.right > meta.left && r.top < meta.bottom && r.bottom > meta.top
        return { delta: Math.abs((r.left + r.right - nav.left - nav.right) / 2), intersects }
      })
      expect(measured.delta, `${name} at ${width}x${height}`).toBeLessThan(1.5)
      expect(measured.intersects).toBe(false)
    }
  }
})

test('normalizing docks and receivers use the standard Unicode names', async ({ page }) => {
  test.skip(!!process.env.PLAYWRIGHT_TEST_PREVIEW, 'Development-only navigation')
  await start(page)
  for (const [i, stage] of stages.entries()) {
    if (!stage.docks.some((dock) => dock.kind) && !stage.cable?.lines.some((gate) => gate.form))
      continue
    await page.evaluate((n) => sessionStorage.setItem('unicodd.crossing.dev-preview', String(n)), i)
    await page.reload()
    await expect(page.getByRole('heading', { name: stage.name, exact: true })).toBeVisible()
    for (const [j, spec] of stage.docks.entries()) {
      const label = spec.kind === 'press' ? 'NFC' : spec.kind === 'split' ? 'NFD' : undefined
      if (!label) continue
      await expect(dock(page, j).locator('.station')).toHaveText(label)
      await expect(dock(page, j)).toHaveAccessibleName(new RegExp(label))
    }
    for (const [j, spec] of (stage.cable?.lines ?? []).entries()) {
      if (!spec.form) continue
      const receiver = page.locator(`[data-wire="${j}"]`)
      await expect(receiver.locator('.form')).toHaveText(spec.form)
      await expect(receiver).toHaveAccessibleName(new RegExp(spec.form))
    }
    await page.getByRole('button', { name: 'Rules' }).click()
    const rules = page.getByRole('dialog', { name: /Rules/ })
    await expect(rules).not.toContainText(/\b(?:Press|Split)\b/)
    await expect(rules).toContainText(/NFC|NFD/)
    await rules.getByRole('button', { name: 'Close rules' }).click()
  }
})

test('sound effects have more headroom-controlled gain without changing the music setting', async ({
  page,
}) => {
  // Capture the actual Web Audio master bus and HTMLAudioElement for independent volume checks.
  await page.addInitScript(() => {
    const createGain = AudioContext.prototype.createGain
    const audio = window as Window & {
      crossingAudio?: { effects?: GainNode; music?: HTMLAudioElement }
    }
    audio.crossingAudio = {}
    AudioContext.prototype.createGain = function () {
      const node = createGain.call(this)
      audio.crossingAudio!.effects ??= node
      return node
    }
    window.Audio = new Proxy(window.Audio, {
      construct(target, args) {
        const element = Reflect.construct(target, args) as HTMLAudioElement
        audio.crossingAudio!.music = element
        return element
      },
    })
  })
  await start(page)
  await dock(page, 0).click()
  const volumes = () =>
    page.evaluate(() => {
      const audio = (
        window as Window & { crossingAudio?: { effects?: GainNode; music?: HTMLAudioElement } }
      ).crossingAudio
      return { effects: audio?.effects?.gain.value, music: audio?.music?.volume }
    })
  await expect.poll(async () => (await volumes()).effects).toBeCloseTo(1.6, 2)
  expect((await volumes()).music).toBeCloseTo(0.2, 2)
  await page.getByRole('button', { name: 'Settings' }).click()
  const settings = page.getByRole('dialog', { name: 'Settings' })
  const slider = settings.getByRole('slider', { name: 'Sound effects volume' })
  await slider.fill('50')
  await expect.poll(async () => (await volumes()).effects).toBeCloseTo(0.8, 2)
  await slider.fill('0')
  await expect.poll(async () => (await volumes()).effects).toBeCloseTo(0, 2)
  expect((await volumes()).music).toBeCloseTo(0.2, 2)
})
