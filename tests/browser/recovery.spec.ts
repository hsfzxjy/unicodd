import { printRecipe } from '../release-fixture'
import { queueFixture } from '../queue-fixture'
import { seedCampaign } from './campaign-save'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { commandControl } from './command-controls'
import { brokerFixture } from '../broker-fixture'
import { campaignKey } from '../../src/lib/campaign'

const log = (page: Page) => page.getByRole('log', { name: 'Terminal transcript' })
const last = (page: Page) => log(page).locator('.terminal-entry').last()
const link = (page: Page, name: string) =>
  log(page).getByRole('button', { name, exact: true }).last()
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true })
const choice = (page: Page, name: string) => page.getByRole('combobox', { name, exact: true })
const run = (page: Page) => page.getByRole('button', { name: 'Run', exact: true })

async function seedIndexSave(page: Page) {
  await seedCampaign(page, {
    version: 1,
    current: '003-the-index',
    completed: ['001-the-relay', '002-dead-letter', '003-the-index'],
    delivered: [
      'favor',
      'missing-notice',
      'missing-notice-reply',
      'spoke-to-her',
      'we-have-the-records',
    ],
    read: ['we-have-the-records'],
  })
}

test('requires the filed approvals in the development entry', async ({ page }) => {
  test.skip(Boolean(process.env.PLAYWRIGHT_TEST_PREVIEW), 'Requires the development entry')
  await page.goto('/?scenario=006-the-release')
  await log(page).waitFor({ timeout: 20_000 })
  await expect(page.getByRole('combobox', { name: 'Case' })).toHaveValue('006-the-release')
  const input = field(page, 'Terminal command')
  await input.fill('preview ' + printRecipe.join(' '))
  await input.press('Enter')
  await expect(last(page)).toContainText('preview is unavailable with the current access.')
  expect(await page.evaluate((key) => localStorage.getItem(key), campaignKey)).toBeNull()
})

test('keeps the Release briefing visible in a short viewport', async ({ page }) => {
  test.skip(Boolean(process.env.PLAYWRIGHT_TEST_PREVIEW), 'Requires the development entry')
  const errors: Error[] = []
  page.on('pageerror', (error) => errors.push(error))
  await page.setViewportSize({ width: 390, height: 420 })
  await page.goto('/?debug=1&scenario=006-the-release')
  await log(page).waitFor({ timeout: 20_000 })
  await expect(log(page).getByText('Both owners gave consent.', { exact: false })).toBeInViewport({
    ratio: 1,
  })
  await page.setViewportSize({ width: 390, height: 400 })
  await expect(log(page).getByText('Both owners gave consent.', { exact: false })).toBeInViewport({
    ratio: 1,
  })
  const checks = page.getByRole('button', { name: /^Progress:/ })
  await expect(checks).toBeInViewport()
  await checks.click()
  const progress = page.getByRole('region', { name: 'Progress', exact: true })
  await expect(progress.locator('.case-next')).toHaveText(/Next step\s*Fit the audit printout/)
  await progress.getByText('Host checks', { exact: true }).click()
  await expect(progress).toContainText('Checks the plan, approvals, preview and rollback readiness')
  await checks.click()
  await commandControl(page, 'ls', undefined, true)
  await expect(link(page, 'README')).toBeInViewport({ ratio: 1 })
  await link(page, 'mail/').scrollIntoViewIfNeeded()
  await expect(link(page, 'mail/')).toBeInViewport()
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  expect(errors).toEqual([])
})

for (const [width, height] of [
  [375, 812],
  [390, 844],
  [768, 1024],
  [1280, 800],
  [1440, 900],
]) {
  test.describe('Recovery · ' + width + ' × ' + height, () => {
    test.use({ viewport: { width, height }, isMobile: width <= 600, hasTouch: width <= 768 })

    test('continues an Index save through all three scenarios using graphical controls', async ({
      page,
      context,
    }, info) => {
      const act = (target: Locator) => (width <= 768 ? target.tap() : target.click())
      const submit = () => act(run(page))
      const fill = async (name: string, value: string) => {
        const editor = field(page, name)
        await editor.scrollIntoViewIfNeeded()
        await editor.fill(value)
      }
      const choose = async (name: string, value: string) => {
        const editor = choice(page, name)
        await editor.scrollIntoViewIfNeeded()
        await editor.selectOption(value)
      }
      const capture = async (name: string) => {
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
        expect(await log(page).evaluate((el) => el.scrollWidth)).toBe(
          await log(page).evaluate((el) => el.clientWidth),
        )
        await page.screenshot({ path: info.outputPath(name + '.png') })
      }

      await seedIndexSave(page)
      await page.goto('/')
      await expect(page.getByRole('combobox', { name: 'Case' })).toHaveValue('003-the-index')
      await commandControl(page, 'local campaign', act, true)
      await act(link(page, 'The Backlog'))
      await act(link(page, 'I reopened both cases'))
      await expect(last(page)).toContainText(
        'The queue team has both rows. I can only see one in review.',
      )
      await commandControl(page, 'ls', act, true)
      await act(link(page, 'queue/'))
      await act(link(page, 'snapshot.txt'))
      const snapshot = last(page).getByRole('region', { name: 'File /queue/snapshot.txt' })
      for (const point of ['U+0041', 'U+00C5', 'U+0061', 'U+00E4'])
        await expect(snapshot.getByRole('button', { name: 'Inspect ' + point })).toBeVisible()
      await act(snapshot.getByRole('button', { name: 'Inspect U+00C5' }))
      await expect(last(page)).toContainText('U+00C5')
      await commandControl(page, 'collate', act)
      await submit()
      await expect(last(page)).toContainText('equal')
      const { anchor, other } = await queueFixture()
      await commandControl(page, 'queue-view', act, true)
      await expect(last(page)).toContainText('Printer Q-27')
      await expect(last(page)).toContainText('Deployed bookmark would resume at')
      await expect(last(page)).toContainText('AP-T003')
      await commandControl(page, 'resume', act)
      await expect(field(page, 'Title witness')).toHaveValue('')
      await expect(field(page, 'Appeal ID')).toHaveValue('')
      await fill('Title witness', other.title)
      await fill('Appeal ID', other.id)
      await submit()
      await expect(last(page)).toContainText('does not identify the intake row')
      await expect(last(page)).toContainText('Skipped rows' + other.id)
      if (width > 830) {
        const appeal = field(page, 'Appeal ID')
        await appeal.selectText()
        await commandControl(page, 'queue-view', act)
        await expect(last(page)).toContainText('Printer Q-27')
        await expect(field(page, 'Title witness')).toHaveValue(other.title)
        await expect(appeal).toHaveValue(other.id)
        expect(
          await appeal.evaluate((input: HTMLTextAreaElement) => [
            input.selectionStart,
            input.selectionEnd,
          ]),
        ).toEqual([0, other.id.length])
      }
      if (width < 600) {
        await page.setViewportSize({ width, height: 435 })
        await expect(run(page)).toBeInViewport({ ratio: 1 })
        await fill('Appeal ID', 'deployed-v1')
        await submit()
        await expect(last(page)).toContainText('archived cursor profile differs')
        await expect(field(page, 'Appeal ID')).toHaveValue('deployed-v1')
        await capture('01-resume-keyboard-height')
        await page.setViewportSize({ width, height })
      }
      await fill('Appeal ID', anchor.id)
      await submit()
      await expect(
        last(page).getByRole('heading', { name: 'Printer continuation verified' }),
      ).toBeVisible()
      const report = last(page).getByRole('list', { name: 'Report' })
      await expect(report.getByRole('listitem').filter({ hasText: /Page 1/ })).toContainText(
        'AP-2917AP-T001',
      )
      await expect(report.getByRole('listitem').filter({ hasText: /Page 2/ })).toContainText(
        'AP-T002AP-T003',
      )
      await capture('01-printer-continuation')
      await act(link(page, '/queue/provenance.txt'))
      await expect(last(page)).toContainText('Registration 0001842: genuine incident intake')
      await commandControl(page, 'recover', act)
      await fill('First appeal', other.id)
      await fill('Second appeal', 'AP-T001')
      await submit()
      await expect(last(page)).toContainText('Migration records are excluded')
      await fill('Second appeal', anchor.id)
      await submit()
      await expect(
        last(page).getByRole('heading', { name: 'Both appeals recovered' }),
      ).toBeVisible()
      await act(link(page, '/outbox/review-handoff.txt'))
      await expect(
        last(page).getByRole('heading', { name: 'The Backlog · Complete' }),
      ).toBeVisible()
      await act(link(page, 'The Handshake'))
      await act(link(page, 'Both cases are open'))
      await expect(last(page)).toContainText('The owners sent them separately')

      const { claims } = await brokerFixture()
      const [first, second] = claims
      const [, otherHandle] = second.args
      await commandControl(page, 'lookup', act)
      await expect(choice(page, 'Shard')).toHaveValue('intake')
      await fill('Channel query', first.channel)
      await submit()
      await expect(last(page)).toContainText('Candidate handles')
      await expect(last(page)).toContainText(otherHandle)
      await expect(last(page)).not.toContainText(first.receipt)
      await commandControl(page, 'lookup', act)
      await choose('Shard', 'desk')
      await fill('Channel query', first.channel)
      await submit()
      await expect(last(page)).toContainText(first.args[3])
      await expect(
        last(page).getByRole('button', { name: 'U+0131', exact: true }).first(),
      ).toBeVisible()
      await commandControl(page, 'fetch-consent', act)
      await fill('Appeal', first.args[0])
      await fill('Broker handle', otherHandle)
      await fill('Intake key', first.args[2])
      await act(field(page, 'Desk key'))
      await act(link(page, 'Use mapped key'))
      await expect(field(page, 'Desk key')).toHaveValue(first.args[3])
      if (width === 390) {
        await page.setViewportSize({ width, height: 430 })
        await expect(run(page)).toBeInViewport({ ratio: 1 })
        await capture('02-consent-keyboard-height')
        await page.setViewportSize({ width, height })
      }
      await submit()
      await expect(last(page)).toContainText('The claim does not match the scoped consent.')
      await expect(field(page, 'Desk key')).toHaveValue(first.args[3])
      await fill('Broker handle', first.args[1])
      await submit()
      await expect(last(page)).toContainText(first.owner)
      if (width === 390) {
        await page.reload()
        const progress = page.getByRole('button', { name: /^Progress:/ })
        await act(progress)
        await expect(page.getByRole('region', { name: 'Progress' })).toContainText(
          '1 of 2 receipts retrieved',
        )
        await act(progress)
      }
      await commandControl(page, 'fetch-consent', act)
      for (const [index, field] of ['Appeal', 'Broker handle', 'Intake key', 'Desk key'].entries())
        await fill(field, second.args[index])
      await submit()
      await expect(last(page)).toContainText(second.owner)
      await commandControl(page, 'bind-consents', act)
      await act(field(page, 'Receipt one'))
      await act(link(page, 'Use receipt ID'))
      await expect(field(page, 'Receipt one')).toHaveValue(second.receipt)
      await fill('Receipt two', first.receipt)
      await submit()
      await expect(
        last(page).getByRole('heading', { name: 'Owner consent verified' }),
      ).toBeVisible()
      await act(link(page, '/outbox/authorization.txt'))
      await expect(
        last(page).getByRole('heading', { name: 'The Handshake · Complete' }),
      ).toBeVisible()
      if (width === 1280) await capture('03-filed-authorization')
      await act(link(page, 'The Release'))
      await act(link(page, 'Before you run the split'))
      await expect(last(page)).toContainText(
        'the preview put an account number beside the wrong label.',
      )

      await commandControl(page, 'ls', act, true)
      await act(link(page, 'mail/'))
      await act(link(page, '04-release-conditions'))
      await expect(last(page)).toContainText('two intact owner records')
      await commandControl(page, 'ls', act, true)
      await act(link(page, 'samples/'))
      await act(link(page, 'preview.txt'))
      await act(link(page, 'Inspect U+0301, ◌́'))
      await expect(log(page).getByRole('region', { name: 'Unicode U+0301' })).toContainText(
        'COMBINING ACUTE ACCENT',
      )
      await commandControl(page, 'preview', act)
      await expect(field(page, 'Layout')).toHaveValue('')
      await expect(field(page, 'Cut')).toHaveValue('')
      await expect(choice(page, 'Isolation')).toHaveValue('all')
      await expect(choice(page, 'Control notation')).toHaveValue('uplus')
      await fill('Layout', printRecipe[0])
      await fill('Cut', 'utf16:4')
      await submit()
      await expect(last(page)).toContainText('invalid UTF-16')
      await expect(field(page, 'Cut')).toHaveValue('utf16:4')
      if (width === 390) {
        await page.setViewportSize({ width, height: 435 })
        await expect(run(page)).toBeInViewport({ ratio: 1 })
        await capture('02-audit-retry-keyboard-height')
        await page.setViewportSize({ width, height })
      }
      await fill('Cut', printRecipe[1])
      await submit()
      await expect(last(page)).toContainText('Audit preview passed')
      const mixed = log(page)
        .locator('.terminal-entry')
        .filter({ hasText: 'Audit preview passed' })
        .last()
        .locator('.report-row')
        .filter({ hasText: 'تمت' })
      await expect(mixed).toContainText('42/64 UTF-8 bytes')
      await expect(mixed.locator('[data-resource-text] bdi')).toHaveText([
        'ID=0002917',
        'TXT=تمت ا',
        'ST=APPROVED',
      ])
      await expect(last(page)).toContainText('Café')
      await expect(last(page)).toContainText('👩‍💻')
      await expect(last(page)).toContainText('[U+202E]')
      if (width === 1440) {
        await context.grantPermissions(['clipboard-read', 'clipboard-write'])
        await act(mixed.getByRole('button', { name: 'Copy line' }))
        await expect
          .poll(() => page.evaluate(() => navigator.clipboard.readText()))
          .toBe('ID=0002917|TXT=\u2068تمت ا\u2069|ST=APPROVED')
      }
      await mixed.scrollIntoViewIfNeeded()
      await capture('02-audit-fields')

      await commandControl(page, 'verify', act, true)
      await expect(last(page).getByRole('heading', { name: 'Dry run passed' })).toBeVisible()
      await commandControl(page, 'verify', act, true)
      await expect(last(page)).toContainText(
        'Both original registrations and rollback snapshot verified.',
      )
      await expect(log(page).getByRole('heading', { name: 'Dry run passed' })).toHaveCount(1)
      const progress = page.getByRole('button', { name: /^Progress:/ })
      await expect(progress).toHaveAccessibleName(/2 of 3 case steps complete/)
      await act(progress)
      const details = page.getByRole('region', { name: 'Progress', exact: true })
      await expect(details.locator('.case-next')).toHaveText(/Last step\s*Apply the account split/)
      await act(progress)
      await commandControl(page, 'commit', act)
      await expect(page.getByRole('button', { name: /^Change command:/ })).toContainText('commit')
      await expect(log(page).getByRole('heading', { name: 'The Release · Complete' })).toHaveCount(
        0,
      )
      await submit()
      await expect(last(page)).toContainText('RECOVERY COMPLETE')
      await expect(
        last(page).getByRole('heading', { name: 'The Release · Complete' }),
      ).toBeVisible()
      await expect(last(page)).toContainText('0001842Mira')
      await expect(last(page)).toContainText('0002917Mіra')
      await expect(
        last(page).getByRole('button', { name: 'U+0456', exact: true }).first(),
      ).toBeVisible()
      const replies = last(page).getByRole('list', { name: 'New mail' })
      await expect(replies.getByRole('button')).toHaveText([
        'It worked',
        'Thank you',
        'Local recovery closed',
      ])
      await expect(replies.getByRole('button', { name: 'It worked' })).toHaveAccessibleDescription(
        'Mira / Registration 0002917 Unread',
      )
      await expect(last(page).getByRole('list', { name: 'Next case' })).toContainText(
        'The Other Side',
      )
      await last(page)
        .getByRole('heading', { name: 'The Release · Complete' })
        .scrollIntoViewIfNeeded()
      await capture('03-release-closeout')
      await last(page)
        .getByRole('button', { name: 'U+0456', exact: true })
        .first()
        .scrollIntoViewIfNeeded()
      await capture('03-restored-identities')

      await act(replies.getByRole('button', { name: 'It worked' }))
      await expect(last(page)).toContainText('Only mine.')
      await expect(page.getByRole('button', { name: /^Session: @audit-06/ })).toBeVisible()
      await act(page.getByRole('button', { name: /^Open local inbox/ }))
      await act(link(page, 'Thank you'))
      await expect(last(page)).toContainText('Please tell Support both cases can close.')
      await capture('04-ending')
      await page.reload()
      const goal = page.getByRole('button', { name: 'Goal: Complete', exact: true })
      await act(goal)
      await expect(page.getByRole('region', { name: 'Goal', exact: true })).toContainText(
        'Complete',
      )
      await act(goal)
      await commandControl(page, 'commit', act)
      await submit()
      await expect(last(page)).toContainText('Transaction already applied.')
      await expect(last(page)).toContainText('Printout 0002917')
      await act(page.getByRole('button', { name: /^Open local inbox/ }))
      await expect(link(page, 'It worked')).toHaveAccessibleDescription(
        'it-worked · Mira / Registration 0002917 Read',
      )
      await expect(last(page).getByRole('button', { name: 'Thank you', exact: true })).toHaveCount(
        1,
      )
    })
  })
}
