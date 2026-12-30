import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import initWasm from '../../src/lib/wasm/pkg/unicodd_core.js'
import { chapters, stages } from '../../src/crossing/stages.ts'
import { hasLogbookCard, logbookCards } from '../../src/crossing/logbookCards.ts'
import { minimums, specialCards, type Postcard } from '../../src/crossing/postcards.ts'
import { boardKind, initial, move, solved, type Stage } from '../../src/crossing/rules.ts'
import { fleetStamps, stampAction, unpack } from '../../src/crossing/fleet.ts'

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

type Step = [number, number]
function solveRewardStop(stage: Stage): Step[] {
  const norm = (v: string, f: 'NFC' | 'NFD') => v.normalize(f)
  const first = initial(stage)
  const queue = [{ board: first, path: [] as Step[] }]
  const visited = new Set([JSON.stringify(first)])
  for (const { board, path } of queue) {
    if (solved(stage, board, norm)) return path
    const actions: Step[] = []
    if (stage.print) {
      for (let from = 0; from < [...board[0]].length * 3; from++)
        for (const to of stage.print.dies.keys()) actions.push([from, to])
    } else if (stage.fleet) {
      for (const from of stage.fleet.piers.keys()) {
        for (const to of stage.fleet.piers.keys()) actions.push([from, to])
        for (const die of fleetStamps(stage.fleet).keys())
          for (const slot of unpack(board[from]).keys())
            actions.push([stampAction(stage.fleet, die, from), slot])
      }
    }
    for (const step of actions) {
      const result = move(stage, board, ...step, norm)
      if ('error' in result) continue
      const key = JSON.stringify(result.board)
      if (visited.has(key)) continue
      visited.add(key)
      queue.push({ board: result.board, path: [...path, step] })
    }
  }
  throw Error('Unreachable stop: ' + stage.name)
}
async function seedRewardChapter(page: Page, current: Stage, completed: Stage[], unreadId: string) {
  await initWasm({
    module_or_path: await readFile(
      new URL('../../src/lib/wasm/pkg/unicodd_core_bg.wasm', import.meta.url),
    ),
  })
  const saved = {
    chart: JSON.stringify(
      stages.map((s) => {
        const k = boardKind(s)
        return k === 'lights' ? [s.docks, s.routes] : [k, s[k]]
      }),
    ),
    current: stages.indexOf(current),
    logs: stages.map((s) => {
      const proof = completed.includes(s) ? solveRewardStop(s) : undefined
      return { steps: proof ?? [], cursor: proof?.length ?? 0, proof }
    }),
  }
  await page.addInitScript(
    ({ saved, unreadId }) => {
      if (!localStorage.getItem('unicodd.crossing.v3')) {
        localStorage.setItem('unicodd.crossing.v3', JSON.stringify(saved))
        localStorage.setItem(
          'unicodd.crossing.postcards.v1',
          JSON.stringify([{ kind: 'knowledge', id: unreadId, unread: true }]),
        )
      }
    },
    { saved, unreadId },
  )
  await page.goto('/')
  await expect(page.getByRole('heading', { name: current.name, exact: true })).toBeVisible()
}
async function playRewardStop(page: Page, stage: Stage, path = solveRewardStop(stage)) {
  for (const [a, b] of path) {
    if (stage.print) {
      const first = Math.floor(a / 3),
        last = first + (a % 3)
      await page.locator('[data-print="' + first + '"]').click()
      if (last !== first) await page.locator('[data-print="' + last + '"]').click()
      await page.locator('[data-die="' + b + '"]').click()
    } else {
      await page.locator('[data-fleet="' + a + '"] .name').click()
      await page.locator('[data-fleet="' + b + '"] .name').click()
      await page.locator('[data-boat]').evaluateAll(async (es) => {
        await Promise.all(
          es.flatMap((e) => e.getAnimations().map((a) => a.finished.catch(() => {}))),
        )
      })
    }
  }
}
test('chapter completion presents knowledge and voyage cards in order even with existing unreads', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const chapter = chapters.find((c) => c.name === 'Print')!
  const last = chapter.stops.at(-1)!
  await seedRewardChapter(page, last, chapter.stops.slice(0, -1), 'Old brass')
  await expect(page.locator('.postcard-badge')).toHaveText('1')
  await playRewardStop(page, last)
  const knowledge = page.getByRole('dialog', { name: 'New card', exact: true })
  const postcard = page.getByRole('dialog', { name: 'New postcard' })
  await expect(knowledge).toBeVisible()
  await expect(postcard).toBeHidden()
  await expect(page.locator('.postcard-toast')).toHaveCount(0)
  await knowledge.getByRole('button', { name: 'Next card' }).click()
  await expect(knowledge).toBeHidden()
  await expect(postcard.getByRole('img', { name: 'Print postcard' })).toBeVisible()
  await expect(postcard.getByRole('button', { name: 'Sail on' })).toBeVisible()
  await expect(page.locator('.postcard-badge')).toHaveText('2')
  await postcard.getByRole('button', { name: 'Sail on' }).click()
  await expect(page.getByRole('heading', { name: 'Last in line', exact: true })).toBeVisible()
  await expect(postcard).toBeHidden()
  await page.reload()
  await expect(postcard).toBeHidden()
  await expect(page.locator('.postcard-badge')).toHaveText('2')
})
test('expert stop and chapter awards are shown sequentially without stacking or replaying', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const chapter = chapters.find((c) => c.expertOf === 'Fleet')!
  const normal = chapters.find((c) => c.name === 'Fleet')!
  const last = chapter.stops.at(-1)!
  await seedRewardChapter(
    page,
    last,
    [...normal.stops, ...chapter.stops.slice(0, -1)],
    'Last in line',
  )
  await playRewardStop(page, last)
  const postcard = page.getByRole('dialog', { name: 'New postcard' })
  await expect(postcard.getByRole('img', { name: last.name + ' postcard' })).toBeVisible()
  await postcard.getByRole('button', { name: 'Next card' }).click()
  await expect(postcard.getByRole('img', { name: 'Fleet · Expert postcard' })).toBeVisible()
  await postcard.getByRole('button', { name: 'Chart' }).click()
  await expect(postcard).toBeHidden()
  await expect(page.getByRole('dialog', { name: 'Voyage' })).toBeVisible()
  await expect(page.locator('.postcard-toast')).toHaveCount(0)
  await page.reload()
  await expect(postcard).toBeHidden()
})

// Generate a real, reversible detour rather than invent a score or a proof.
function slowerFleetPath(stage: Stage, path: Step[]): Step[] {
  const norm = (v: string, f: 'NFC' | 'NFD') => v.normalize(f)
  let board = initial(stage)
  for (const [i, step] of path.entries()) {
    for (const from of stage.fleet!.piers.keys()) {
      for (const to of stage.fleet!.piers.keys()) {
        const next = move(stage, board, from, to, norm)
        if ('error' in next || solved(stage, next.board, norm)) continue
        const back = move(stage, next.board, to, from, norm)
        if (!('error' in back) && JSON.stringify(back.board) === JSON.stringify(board))
          return [...path.slice(0, i), [from, to], [to, from], ...path.slice(i)]
      }
    }
    const next = move(stage, board, ...step, norm)
    if ('error' in next) throw Error(next.error)
    board = next.board
  }
  throw Error('Expected a reversible detour')
}

for (const shared of [false, true]) {
  test(
    'expert record updates one card and reopens it: ' + (shared ? 'shared' : 'voyage'),
    async ({ page }) => {
      test.setTimeout(90000)
      await page.setViewportSize({ width: shared ? 320 : 390, height: 844 })
      const chapter = chapters.find((c) => c.expertOf === 'Fleet')!
      const stage = chapter.stops[0]
      if (shared) {
        await initWasm({
          module_or_path: await readFile(
            new URL('../../src/lib/wasm/pkg/unicodd_core_bg.wasm', import.meta.url),
          ),
        })
        await page.goto('/#challenge=one-free-berth')
        await expect(page.getByRole('dialog', { name: stage.name })).toBeVisible()
      } else {
        await seedRewardChapter(
          page,
          stage,
          chapters.find((c) => c.name === 'Fleet')!.stops,
          'Last in line',
        )
      }
      const optimal = solveRewardStop(stage)
      const slower = slowerFleetPath(stage, optimal)
      const stored = () =>
        page.evaluate(
          (id) =>
            JSON.parse(localStorage.getItem('unicodd.crossing.postcards.v1') ?? '[]').filter(
              (c: Postcard) => c.kind === 'challenge' && c.id === id,
            ),
          stage.name,
        )
      const restart = () => page.getByRole('button', { name: 'Restart', exact: true }).click()
      await playRewardStop(page, stage, slower)
      const first = page.getByRole('dialog', { name: 'New postcard' })
      await expect(first.getByRole('img', { name: stage.name + ' postcard' })).toBeVisible()
      expect(await stored()).toMatchObject([{ moves: slower.length }])
      await first.getByRole('button', { name: 'Close postcards' }).click()
      await restart()
      await playRewardStop(page, stage, optimal)
      const record = page.getByRole('dialog', { name: 'New record' })
      await expect(record.getByRole('img', { name: stage.name + ' postcard' })).toBeVisible()
      expect(await stored()).toMatchObject([{ moves: optimal.length }])
      await record.getByRole('button', { name: 'Close postcards' }).click()
      if (!shared) {
        const best = await page.evaluate(
          (i) => JSON.parse(localStorage.getItem('unicodd.crossing.v3')!).logs[i].proof.length,
          stages.indexOf(stage),
        )
        expect(best).toBe(optimal.length)
      }
      await restart()
      await playRewardStop(page, stage, optimal)
      await page.waitForTimeout(650)
      await expect(record).toBeHidden()
      await expect(first).toBeHidden()
      expect(await stored()).toMatchObject([{ moves: optimal.length }])
      await page.reload()
      await expect(record).toBeHidden()
      expect(await stored()).toMatchObject([{ moves: optimal.length }])
      if (shared)
        expect(await page.evaluate(() => localStorage.getItem('unicodd.crossing.v3'))).toBeNull()
    },
  )
}

for (const viewport of [
  { width: 320, height: 568 },
  { width: 1180, height: 650 },
]) {
  test(
    'all-read and fixed collection navigation at ' + viewport.width + 'px',
    async ({ page }, testInfo) => {
      await page.setViewportSize(viewport)
      const cards: Postcard[] = [
        ...chapters.map((c) => ({ kind: 'voyage' as const, id: c.name, unread: true as const })),
        ...Object.entries(minimums).map(([id, moves]) => ({
          kind: 'challenge' as const,
          id,
          moves,
          unread: true as const,
        })),
        ...stages
          .filter((s) => hasLogbookCard(s.name))
          .map((s) => ({ kind: 'knowledge' as const, id: s.name, unread: true as const })),
        { kind: 'special', id: specialCards[0].id, unread: true },
      ]
      await page.addInitScript((data) => {
        if (!localStorage.getItem('unicodd.crossing.postcards.v1'))
          localStorage.setItem('unicodd.crossing.postcards.v1', JSON.stringify(data))
      }, cards)
      await page.goto('/#postcards')
      const modal = page.getByRole('dialog', { name: 'Postcards' })
      const header = modal.locator('.postcard-heading')
      const tabs = modal.getByRole('group', { name: 'Postcard categories' })
      const contents = modal.locator('.postcard-collection')
      const readAll = modal.getByRole('button', { name: 'Mark all as read' })
      // The #postcards route intentionally opens Secrets. Switch to Voyage first.
      await tabs.getByRole('button', { name: /Voyage/ }).click()
      await expect(modal.locator('.mini-sky')).toHaveCount(chapters.length)
      const scenes = await modal
        .locator('.mini-sky')
        .evaluateAll((nodes) =>
          nodes.map((node) => (node as HTMLElement).style.getPropertyValue('--mini-boat-x')),
        )
      expect(new Set(scenes).size).toBeGreaterThan(4)
      await expect(modal.getByRole('img', { name: 'Print postcard' })).toHaveCount(0)
      await tabs.getByRole('button', { name: /Knowledge/ }).click()
      const knowledge = modal.locator('.postcard-thumbnail.knowledge')
      await expect(knowledge.locator('.plate.thumbnail .engraving')).toHaveCount(
        Object.keys(logbookCards).length,
      )
      await expect(knowledge.locator('.mini-sky')).toHaveCount(0)
      await expect(knowledge.locator('.plate-compass')).toHaveCount(0)
      await expect(knowledge.locator('.new-mark')).toHaveCount(Object.keys(logbookCards).length)
      for (const [name, card] of Object.entries(logbookCards)) {
        const tile = knowledge.filter({ has: page.getByText(name, { exact: true }) })
        await expect(tile.locator('.operator')).toHaveText(card.plate[1])
        await expect(tile.locator('.operand')).toHaveCount(2)
      }
      const overflows = await knowledge
        .locator('.plate, .engraving, .operand')
        .evaluateAll((nodes) =>
          nodes
            .filter((node) => node.scrollWidth > node.clientWidth + 1)
            .map((node) => node.textContent),
        )
      expect(overflows).toEqual([])
      await page.screenshot({ path: testInfo.outputPath('knowledge-collection.png') })
      await expect(readAll).toBeEnabled()
      await expect(modal.locator('.category-dot')).toHaveCount(4)
      const before = await header.boundingBox(),
        beforeTabs = await tabs.boundingBox()
      expect(await contents.evaluate((e) => e.scrollHeight > e.clientHeight)).toBe(true)
      await contents.evaluate((e) => {
        e.scrollTop = e.scrollHeight
      })
      expect(await contents.evaluate((e) => e.scrollTop)).toBeGreaterThan(0)
      expect((await header.boundingBox())!.y).toBeCloseTo(before!.y, 1)
      expect((await tabs.boundingBox())!.y).toBeCloseTo(beforeTabs!.y, 1)
      expect(await modal.evaluate((e) => e.scrollTop)).toBe(0)
      await readAll.click()
      await expect(readAll).toBeDisabled()
      await expect(modal.locator('.category-dot')).toHaveCount(0)
      await expect(modal.locator('.new-mark')).toHaveCount(0)
      await expect(page.locator('.postcard-badge')).toHaveCount(0)
      await tabs.getByRole('button', { name: /Secrets/ }).click()
      await expect(modal.locator('.secret-new')).toHaveCount(0)
      const stored = await page.evaluate(() =>
        JSON.parse(localStorage.getItem('unicodd.crossing.postcards.v1')!),
      )
      expect(stored).toHaveLength(cards.length)
      expect(stored.every((c: Postcard) => !c.unread)).toBe(true)
      await modal.getByRole('button', { name: 'Close postcards' }).click()
      await expect(page).not.toHaveURL(/#postcards/)
      await page.reload()
      await expect(page.locator('.postcard-badge')).toHaveCount(0)
      await page.getByRole('button', { name: 'Postcards', exact: true }).click()
      await expect(modal.getByRole('button', { name: 'Mark all as read' })).toBeDisabled()
      await expect(modal.locator('.category-dot')).toHaveCount(0)
    },
  )
}
