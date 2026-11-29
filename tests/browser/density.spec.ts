import { noticeFixture } from '../notice-fixture'
import { brokerHandoffs } from '../broker-fixture'
import { releaseCase } from '../release-fixture'
import { expect, test } from '@playwright/test'
import { seedCampaign } from './campaign-save'
import { skipOpening } from './opening'

test.beforeEach(async ({ page }) => {
  await skipOpening(page)
})

for (const [width, height] of [
  [320, 568],
  [390, 430],
  [900, 430],
]) {
  test.describe(`${width} × ${height} density`, () => {
    const phone = width < 600
    test.use({
      viewport: { width, height },
      hasTouch: phone,
      isMobile: phone,
      reducedMotion: 'reduce',
    })

    test('keeps a long reconstruction draft editable with the Goal and Unicode tools open', async ({
      page,
    }) => {
      const button = (name: string) => page.getByRole('button', { name, exact: true })
      const input = (name: string) => page.getByRole('textbox', { name, exact: true })
      const log = page.getByRole('log')
      const free = input('Terminal command')
      const run = async (command: string) => {
        await free.fill(command)
        await free.press('Enter')
      }
      await page.goto('/')
      await button('relay-07').last().click()
      await run('login 𝐌AINT')
      await run('cat /queue/8c2f.msg')
      await page.getByRole('combobox', { name: 'Case' }).selectOption('002-dead-letter')
      const { proofs } = await noticeFixture()
      await run('restore-notice ' + proofs[0].args.join(' '))
      await run('cat /delivered/2917.msg')
      await page.getByRole('combobox', { name: 'Case' }).selectOption('003-the-index')
      await run('reconcile Mіra')
      const goal = button('Goal: In progress')
      if (phone) {
        const picker = button('Commands')
        await free.fill('draft 🧪')
        await free.press('Home')
        await picker.tap()
        await expect(page.getByRole('menu', { name: 'Commands' })).toBeInViewport({ ratio: 1 })
        await page.keyboard.press('Escape')
        await expect(picker).toBeFocused()
        await expect(free).toHaveValue('draft 🧪')
        expect(await free.evaluate((field: HTMLInputElement) => field.selectionStart)).toBe(0)
        await picker.tap()
        await page.getByRole('menuitemradio', { name: /^reconstruct / }).tap()
      } else await run('reconstruct')

      const header = input('Original name A')
      const envelope = input('Original name B')
      const draft = (phone ? 'a🧪é\u200b' : 'a🧪é\n').repeat(28)
      await expect(header).toBeFocused()
      await header.fill(draft)
      await header.press('Control+End')
      expect(await header.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeGreaterThan(0)
      expect(await header.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
      await expect(
        page.getByText('140 total', { exact: true }).filter({ visible: true }),
      ).toBeVisible()
      const label = page.getByText('Original name A', { exact: true })
      await expect(label).toHaveCSS('font-family', /^system-ui\b/u)
      if (phone) {
        const field = (await header.boundingBox())!
        expect(field.y).toBeGreaterThan((await label.boundingBox())!.y)
        expect(field.width).toBeGreaterThan(width - 40)
      }

      await goal.click()
      await expect(page.getByRole('region', { name: 'Goal', exact: true })).toContainText(
        'Verify both original registrations',
      )
      const kind = page.getByRole('combobox', { name: 'Original name A inspector type' })
      await kind.selectOption('utf-8')
      const inspector = page.getByRole('region', { name: 'Original name A Unicode inspector' })
      const status = inspector.getByText(/^Page \d+ of \d+$/)
      const byteGroups = inspector.getByRole('button', { name: /^Byte offset/ })
      await expect(status).toBeHidden()
      await expect(byteGroups).toHaveCount(140)
      await expect(byteGroups.first()).toBeInViewport({
        ratio: phone ? 1 : 0.1,
      })
      await expect(button('Run')).toBeInViewport({ ratio: 1 })
      await expect(log).toBeInViewport({ ratio: 1 })
      expect((await log.boundingBox())!.height).toBeGreaterThanOrEqual(100)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      const quick = page.getByRole('group', { name: 'Quick actions' })
      if (phone) {
        await expect(quick).toBeHidden()
        await expect(button('Earlier reads')).toBeInViewport({ ratio: 1 })
        await kind.selectOption('code-points')
        await expect(status).toHaveCount(0)
        const points = inspector
          .getByRole('group', { name: 'Original name A code points' })
          .getByRole('button')
        await expect(points).toHaveCount(140)
        await expect(points.first()).toBeInViewport({ ratio: 1 })
        const last = points.last()
        await last.tap()
        await expect(last).toHaveAttribute('aria-pressed', 'true')
        expect(
          await header.evaluate((field: HTMLTextAreaElement) => [
            field.selectionStart,
            field.selectionEnd,
          ]),
        ).toEqual([167, 168])
      } else expect((await quick.boundingBox())!.height).toBeLessThan(45)

      await header.press('Enter')
      await expect(envelope).toBeFocused()
      await expect(envelope).toBeInViewport({ ratio: 1 })
      await envelope.fill('🧪é')
      await envelope.press('Home')
      await envelope.press('Shift+ArrowRight')
      await envelope.press('Shift+Tab')
      await expect(header).toBeFocused()
      await expect(header).toBeInViewport({ ratio: 1 })
      await expect(header).toHaveValue(draft)
      await header.press('Enter')
      expect(await envelope.evaluate((el) => (el as HTMLTextAreaElement).selectionEnd)).toBe(2)
      await button('Run').click()
      await expect(log.locator('.terminal-entry').last().locator('.error')).toBeVisible()
      await expect(header).toHaveValue(draft)
      await expect(envelope).toHaveValue('🧪é')
    })
  })
}

test('compact normalization keeps each form visible and represents only equal results together', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const command = page.getByRole('textbox', { name: 'Terminal command' })
  await command.fill('inspect U+01FA')
  await command.press('Enter')
  const inspection = page.getByRole('region', { name: 'Unicode U+01FA' })
  const rows = inspection.locator('.inspection-form:visible')
  await expect(rows).toHaveCount(2)
  await expect(rows.first().locator('dt code:visible')).toHaveText(['NFC', 'NFKC'])
  await expect(rows.last().locator('dt code:visible')).toHaveText(['NFD', 'NFKD'])
  await expect(rows.first().locator('dd code')).toHaveText(['U+01FA'])
  await expect(rows.last().locator('dd code')).toHaveText(['U+0041', 'U+030A', 'U+0301'])
  await expect(
    inspection.getByText('Changed', { exact: true }).filter({ visible: true }),
  ).toHaveCount(1)
  await rows.last().getByRole('button', { name: 'Insert NFD' }).click()
  await expect(command).toHaveValue('A\u030a\u0301')
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(rows).toHaveCount(4)
  await expect(rows.locator('dt code:visible')).toHaveText(['NFC', 'NFD', 'NFKC', 'NFKD'])
  await expect(
    inspection.getByText('Changed', { exact: true }).filter({ visible: true }),
  ).toHaveCount(2)
})

test('keeps the focused text parameter inside its scrollport through live resizing', async ({
  page,
}, info) => {
  const approvals = (await brokerHandoffs())['005-the-handshake']
  await seedCampaign(page, {
    version: 1,
    current: releaseCase,
    discovered: [releaseCase],
    completed: [],
    delivered: [],
    read: [],
    priorHandoffs: { [releaseCase]: approvals },
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const progress = page.getByRole('button', { name: /^Progress:/u })
  await progress.press('Enter')
  const panel = page.getByRole('region', { name: 'Progress', exact: true })
  await expect(panel).toBeVisible()
  const free = page.getByRole('textbox', { name: 'Terminal command' })
  await free.fill('preview')
  await free.press('Space')
  const layout = page.getByRole('textbox', { name: 'Layout', exact: true })
  const isolation = page.getByRole('combobox', { name: 'Isolation', exact: true })
  const field = page.getByRole('textbox', { name: 'Cut', exact: true })
  await expect(layout).toBeFocused()
  await expect(isolation).toHaveValue('all')
  await isolation.selectOption('rtl')
  await layout.fill('LABEL,ST,CASE')
  await layout.press('Enter')
  await expect(field).toBeFocused()
  await field.fill('raw🧪')
  await field.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(3, 5, 'backward'))
  const log = page.getByRole('log')
  const run = page.getByRole('button', { name: 'Run', exact: true })
  for (const [width, height, floor] of [
    [390, 435, 100],
    [320, 360, 72],
    [667, 375, 72],
    [900, 430, 100],
    [390, 430, 100],
    [390, 844, 100],
  ]) {
    await page.setViewportSize({ width, height })
    await expect(field).toBeFocused()
    await expect
      .poll(() =>
        field.evaluate((el: HTMLTextAreaElement) => {
          const editor = el.getBoundingClientRect()
          const scroller = el.closest('.composer-arguments')!
          const bounds = scroller.getBoundingClientRect()
          return (
            editor.top >= bounds.top - 1 && editor.bottom <= bounds.top + scroller.clientHeight + 1
          )
        }),
      )
      .toBe(true)
    await expect(run).toBeInViewport({ ratio: 1 })
    await expect(panel.getByRole('heading', { name: 'Progress', exact: true })).toBeInViewport({
      ratio: 1,
    })
    await expect(panel.getByRole('progressbar', { name: 'Case steps complete' })).toBeInViewport()
    await expect(progress.getByText('0/12', { exact: true })).toBeInViewport()
    await expect.poll(async () => (await log.boundingBox())!.height).toBeGreaterThanOrEqual(floor)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    expect(
      await field.evaluate((el: HTMLTextAreaElement) => [
        el.selectionStart,
        el.selectionEnd,
        el.selectionDirection,
      ]),
    ).toEqual([3, 5, 'backward'])
  }
  await expect(isolation).toHaveValue('rtl')
  await page.screenshot({ path: info.outputPath('preview-selects-390x844.png') })
})

test('labels compact command discovery and leaves room to type at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  await page.getByRole('button', { name: 'relay-07', exact: true }).click()
  await expect(page.getByRole('button', { name: /^Session:.*relay-07/ })).toBeVisible()
  const commands = page.getByRole('button', { name: 'Commands', exact: true })
  await expect(commands).toHaveText('Commands')
  expect((await commands.boundingBox())!.height).toBeGreaterThanOrEqual(32)
  const free = page.getByRole('textbox', { name: 'Terminal command' })
  expect(
    await free.evaluate((el) => {
      const measure = document.createElement('canvas').getContext('2d')!
      const style = getComputedStyle(el)
      measure.font = style.fontSize + ' ' + style.fontFamily
      return el.clientWidth >= measure.measureText('01234567').width
    }),
  ).toBe(true)
  await commands.press('Enter')
  await expect(page.getByRole('menu', { name: 'Commands' })).toBeInViewport()
  await page.keyboard.press('Escape')
  await expect(commands).toBeFocused()
})

test('keeps labelled title controls and switches the panel layout at 830/831px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 830, height: 1024 })
  await page.goto('/')
  const title = page.locator('.frame-title')
  const controls = title.getByRole('button')
  const names = ['Goal', 'Session', 'Progress', 'UI', 'Hosts', 'Mail']
  for (const [index, name] of names.entries()) {
    const button = controls.nth(index)
    await expect(button.getByText(name, { exact: true })).toBeVisible()
    if (index === 0) await button.focus()
    else await page.keyboard.press('Tab')
    await expect(button).toBeFocused()
  }
  const session = title.getByRole('button', { name: /^Session:/u })
  await session.press('Enter')
  const panel = page.getByRole('region', { name: 'Session', exact: true })
  const log = page.getByRole('log')
  await expect(panel).toHaveCSS('position', 'static')
  expect((await log.boundingBox())!.y).toBeGreaterThan((await panel.boundingBox())!.y)
  await page.setViewportSize({ width: 831, height: 1024 })
  await expect(panel).toHaveCSS('position', 'absolute')
  expect((await log.boundingBox())!.y).toBeCloseTo((await panel.boundingBox())!.y, 0)
  await panel.focus()
  await expect(panel).toHaveCSS('outline-style', 'solid')
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await expect(session).toBeFocused()

  const free = page.getByRole('textbox', { name: 'Terminal command' })
  await free.fill('clear')
  await free.press('Enter')
  await expect(log).toBeEmpty()
  await free.fill('whoami')
  await free.press('Enter')
  const edit = log.getByRole('button', { name: 'Edit this command', exact: true })
  await expect(edit).toBeInViewport()
  await session.press('Enter')
  await expect(panel).toBeVisible()
  await edit.focus()
  await expect(panel).toBeHidden()
  await expect(edit).toBeFocused()
  await expect(edit).toBeInViewport({ ratio: 1 })
})

test('adjusts and saves the transcript font size from the UI panel', async ({ page }, info) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  const ui = page.getByRole('button', { name: 'UI', exact: true })
  const panel = page.getByRole('region', { name: 'UI', exact: true })
  const setting = panel.getByRole('group', { name: 'Font size' })
  const size = setting.getByRole('status')
  const decrease = setting.getByRole('button', { name: 'Decrease font size' })
  const increase = setting.getByRole('button', { name: 'Increase font size' })
  const log = page.getByRole('log')
  const prose = log.locator('.transcript-prose').first()
  const prompt = page.getByRole('textbox', { name: 'Terminal command' })
  const uiLabel = ui.getByText('UI', { exact: true })

  await expect(log).toHaveCSS('font-size', '14px')
  await expect(uiLabel).toBeVisible()
  const composerSize = await prompt.evaluate((el) => getComputedStyle(el).fontSize)
  await page.getByRole('button', { name: /^Session:/u }).click()
  await ui.press('Enter')
  await expect(ui).toHaveAttribute('aria-expanded', 'true')
  await expect(panel).toHaveCSS('position', 'absolute')
  await expect(page.getByRole('region', { name: 'Session', exact: true })).toBeHidden()
  await expect(size).toHaveText('14 px')
  await expect(decrease).toHaveText('-')
  await expect(increase).toHaveText('+')

  await decrease.press('Enter')
  await decrease.press('Enter')
  await expect(decrease).toBeDisabled()
  await expect(size).toHaveText('12 px')
  await expect(log).toHaveCSS('font-size', '12px')
  for (let step = 12; step < 24; step++) await increase.press('Enter')
  await expect(increase).toBeDisabled()
  await expect(size).toHaveText('24 px')
  await expect(log).toHaveCSS('font-size', '24px')
  await expect(prose).toHaveCSS('font-size', '24px')
  await expect(prompt).toHaveCSS('font-size', composerSize)
  await page.screenshot({ path: info.outputPath('font-size-desktop.png') })

  await increase.press('Escape')
  await expect(panel).toBeHidden()
  await expect(ui).toBeFocused()
  await page.reload()
  await expect(log).toHaveCSS('font-size', '24px')
  await page.setViewportSize({ width: 320, height: 360 })
  await expect(uiLabel).toBeHidden()
  await expect(ui).toBeInViewport({ ratio: 1 })
  await ui.click()
  await expect(panel).toHaveCSS('position', 'static')
  await expect(size).toHaveText('24 px')
  await expect(increase).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeInViewport({ ratio: 1 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await page.screenshot({ path: info.outputPath('font-size-compact.png') })
  await decrease.click()
  await expect(log).toHaveCSS('font-size', '23px')
})
