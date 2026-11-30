import { alternatePrintRecipe, printRecipe } from '../release-fixture'
import { queueFixture } from '../queue-fixture'
import { noticeFixture } from '../notice-fixture'
import { campaignSave } from '../campaign-save'
import { brokerFixture } from '../broker-fixture'
import { frameFixture } from '../frame-fixture'
import { maskEdits } from '../mask-fixture'
import { parcelMoves } from '../parcel-fixture'
import { production } from '../scenario-content'
import { campaignKey } from '../../src/lib/campaign'
import { seedCampaign } from './campaign-save'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { commandControl } from './command-controls'
import { skipOpening } from './opening'

const transcript = (page: Page) => page.getByRole('log', { name: 'Terminal transcript' })
const link = (page: Page, name: string | RegExp) =>
  transcript(page).getByRole('button', { name, exact: true }).last()
const panel = (page: Page, name: 'Goal' | 'Session' | 'Progress') =>
  page.getByRole('region', { name, exact: true })
const session = (page: Page) => page.getByRole('button', { name: /^Session:/ })
const goalButton = (page: Page, status: string) =>
  page.getByRole('button', { name: 'Goal: ' + status, exact: true })

async function openCampaign(page: Page, path = '/') {
  if (path === '/') await skipOpening(page)
  await page.goto(path)
  await page.getByRole('region', { name: 'Terminal', exact: true }).waitFor()
}

async function run(page: Page, text: string) {
  const tag = page.getByRole('button', { name: /^Change command:/ })
  const input = page.getByRole('textbox', { name: 'Terminal command' })
  await expect(tag.or(input)).toBeVisible()
  if (await tag.count()) {
    await tag.click()
    await page.getByRole('menuitem', { name: 'Edit command name…' }).click()
  }
  await expect(input).toBeEditable()
  await input.fill(text)
  await input.press('Enter')
}

type Activate = (target: Locator) => Promise<void>

async function recoverNotice(page: Page, act: Activate) {
  const { proofs } = await noticeFixture()
  const [headerOrder, envelopeOrder] = proofs[1].args
  await commandControl(page, 'ls', act, true)
  await act(link(page, 'delivered/'))
  await act(link(page, '2917.msg'))
  await expect(transcript(page)).toContainText('under delivery hold')
  await act(link(page, 'README'))
  await act(link(page, '/spool/retained-tests.txt'))
  await act(link(page, 'Inspect U+200D'))
  await expect(transcript(page).getByRole('region', { name: 'Unicode U+200D' })).toBeVisible()
  await act(link(page, '/tools/router-replay.txt'))
  await act(link(page, 'Run a router trial'))
  const order = page.getByRole('textbox', { name: 'Stage order' })
  const submit = page.getByRole('button', { name: 'Run', exact: true })
  await expect(order).toHaveValue('')
  await expect(page.getByRole('combobox', { name: 'Branch' })).toHaveValue('header')
  await expect(page.getByRole('textbox', { name: 'Sample' })).toHaveValue('all')
  await order.fill('strip,hold,lookup')
  await act(submit)
  const firstSample = transcript(page).getByRole('listitem').filter({ hasText: 'H-11' }).last()
  await expect(firstSample).toContainText(/Retained · .*hold clear.*This run · .*hold present/)
  await expect(transcript(page)).toContainText('No observation retained')
  await act(link(page, 'Run a router trial'))
  const sample = page.getByRole('textbox', { name: 'Sample' })
  await sample.selectText()
  await act(link(page, 'Use sample ID'))
  await expect(sample).toHaveValue('H-13')
  await act(link(page, 'Restore the notice copy'))
  const header = page.getByRole('textbox', { name: 'Header order' })
  const envelope = page.getByRole('textbox', { name: 'Envelope order' })
  await expect(header).toHaveValue('')
  await expect(envelope).toHaveValue('')
  await header.fill(headerOrder)
  await envelope.fill(envelopeOrder)
  await act(submit)
  await expect(transcript(page)).toContainText('Adapter behavior reconciled.')
  await expect(transcript(page)).toContainText('Escrow copy 2917 ready for this incident.')
  await expect(page.getByRole('heading', { name: 'Dead Letter · Complete' })).toHaveCount(0)
  await act(link(page, '/delivered/2917.msg'))
  await expect(transcript(page)).toContainText('I think we have the same account')
  await expect(transcript(page)).toContainText('Scope: 8C2F-2917')
  await expect(transcript(page)).toContainText('Directory reference: index-09')
}

test('recovers Dead Letter by graphical actions from the development entry', async ({ page }) => {
  test.skip(
    Boolean(process.env.PLAYWRIGHT_TEST_PREVIEW),
    'Isolated development entry; full graphical production campaign is covered below',
  )
  await page.setViewportSize({ width: 390, height: 420 })
  await openCampaign(page, '/?scenario=002-dead-letter')
  await expect(session(page)).toHaveAccessibleName(/incident reviewer/)
  const notice = page.getByRole('button', { name: /^Progress:/ })
  await expect(notice.locator('.status-mark')).toBeInViewport()
  await notice.click()
  const progress = panel(page, 'Progress')
  await expect(progress.getByRole('progressbar', { name: 'Case steps complete' })).toBeInViewport()
  await expect(progress.locator('.case-next')).toHaveText(
    /Next step\s*Restore the scoped review copy/,
  )
  await progress.getByText('Host checks', { exact: true }).click()
  await expect(progress.getByText('Held in the queue', { exact: true })).toBeVisible()
  const hold = progress.getByText(
    'The live hold remains in force while the incident console reviews the escrow copy.',
  )
  await hold.scrollIntoViewIfNeeded()
  await expect(hold).toBeInViewport()
  const goal = page.getByRole('button', { name: 'Goal: In progress' })
  await goal.click()
  await expect(
    panel(page, 'Goal').getByText(
      'Reconstruct the historical router and read the escrowed copy of notice 2917.',
      {
        exact: false,
      },
    ),
  ).toBeInViewport({ ratio: 1 })
  await goal.click()
  await page.setViewportSize({ width: 1280, height: 800 })
  await recoverNotice(page, (target) => target.click())
  await expect(notice).toHaveAttribute('title', /Notice 2917: Review copy ready/)
  await expect(notice).toHaveAccessibleName(/2 of 2 case steps complete, 1 of 12 cases complete/)
  await expect(goalButton(page, 'Complete')).toBeVisible()
})

test('continues from the Dead Letter completion by keyboard at 390 × 430', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 430 })
  await seedCampaign(page, {
    version: 1,
    current: '002-dead-letter',
    completed: ['001-the-relay'],
    delivered: ['missing-notice'],
    read: [],
  })
  await openCampaign(page)
  await expect(session(page)).toHaveAccessibleName(/@postbox-03/)
  await expect(transcript(page).locator('.arrival')).toHaveText('@postbox-03 · incident reviewer')
  await recoverNotice(page, (target) => target.click())
  const letter = transcript(page).getByRole('region', { name: 'Mail /delivered/2917.msg' })
  const complete = transcript(page).getByRole('heading', { name: 'Dead Letter · Complete' })
  await expect(letter).toBeFocused()
  await expect(letter.locator('.file-path')).toBeInViewport({ ratio: 1 })
  await expect(complete).not.toBeInViewport()
  await page.getByRole('button', { name: 'View completion', exact: true }).press('Enter')
  await expect(complete).toBeFocused()
  await expect(complete).toBeInViewport({ ratio: 1 })

  const scrollTop = () => transcript(page).evaluate((el) => el.scrollTop)
  const end = await scrollTop()
  await page.keyboard.press('Tab')
  const reply = link(page, 'Re: The missing notice')
  await expect(reply).toBeFocused()
  await expect(reply).toHaveAccessibleDescription(/Unread$/u)
  await expect(
    transcript(page).locator('.progress-band + [data-closeout="mail"] + [data-closeout="case"]'),
  ).toContainText('The Index')
  await expect(reply).toBeInViewport({ ratio: 1 })
  expect(await scrollTop()).toBe(end)
  await page.keyboard.press('Tab')
  await expect(link(page, 'The Index')).toBeFocused()
  await expect(link(page, 'The Index')).toBeInViewport({ ratio: 1 })
  await expect(complete).toBeInViewport({ ratio: 1 })
  await page.screenshot({ path: info.outputPath('dead-letter-completion.png') })
})

test('keeps a retried Dead Letter Peak in the file row after reload', async ({ page }, info) => {
  await seedCampaign(page, {
    version: 1,
    current: '002-dead-letter',
    completed: ['001-the-relay'],
    delivered: ['missing-notice'],
    read: [],
  })
  await openCampaign(page)
  await run(page, 'ls /delivered')
  const log = transcript(page)
  const listing = log.getByRole('list', { name: '/delivered', exact: true })
  const peak = listing.getByRole('button', { name: 'Peak /delivered/2917.msg', exact: true })
  const mail = listing.getByRole('region', { name: 'Mail /delivered/2917.msg', exact: true })
  const hold = log.getByText(/Notice 2917 is under delivery hold/u)
  const echoes = log.locator('.command-line bdi')
  await peak.click()
  await expect(listing).toContainText('under delivery hold')
  await expect(echoes).toHaveText(['ls /delivered'])
  await peak.click()
  await expect(peak).toHaveAttribute('aria-expanded', 'false')

  const { proofs } = await noticeFixture()
  const restore = 'restore-notice ' + proofs[1].args.join(' ')
  await run(page, restore)
  await expect(log).toContainText('Escrow copy 2917 ready for this incident.')
  await peak.click()
  await expect(mail).toContainText('I think we have the same account')
  await expect(listing.getByRole('heading', { name: 'Dead Letter · Complete' })).toBeVisible()
  await expect(hold).toHaveCount(0)
  await expect(echoes).toHaveText(['ls /delivered', restore])

  await page.reload()
  await expect(mail).toBeVisible()
  await expect(peak).toHaveAccessibleDescription('Read')
  await expect(echoes).toHaveText(['ls /delivered', restore])
  await peak.scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath('dead-letter-peak-desktop.png') })
  await page.setViewportSize({ width: 390, height: 430 })
  await peak.scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath('dead-letter-peak-compact.png') })
  await page.getByRole('button', { name: 'Earlier reads', exact: true }).click()
  const menu = page.locator('.reads-menu')
  await expect(
    menu.getByRole('button', { name: '/delivered/2917.msg @postbox-03', exact: true }),
  ).toBeVisible()
  await menu.getByRole('button', { name: 'Command output', exact: true }).click()
  const outputs = menu.getByRole('list', { name: 'Command output, newest first' })
  await expect(outputs.getByRole('button', { name: /^restore-notice/u })).toBeVisible()
  await expect(outputs.getByRole('button', { name: /cat \/delivered\/2917\.msg/u })).toHaveCount(0)
})

async function openIndexGraphically(page: Page, act: Activate) {
  await openCampaign(page)
  await expect(page.getByRole('heading', { name: 'The Relay' })).toBeVisible()
  await act(link(page, 'relay-07'))
  await commandControl(page, 'login', act)
  const alias = page.getByRole('textbox', { name: 'Account alias' })
  await alias.fill('AINT')
  await alias.press('Home')
  await commandControl(page, 'ls', act, true)
  await act(link(page, 'notes/'))
  await act(link(page, 'maintenance-frame.txt'))
  await expect(transcript(page)).toContainText('8 UTF-8 bytes')
  await act(link(page, 'print-samples.txt'))
  await act(link(page, /Inspect U\+1D40C/))
  await act(
    transcript(page)
      .getByRole('region', { name: 'Unicode U+1D40C' })
      .getByRole('button', { name: 'Insert', exact: true }),
  )
  await expect(alias).toHaveValue('\u{1D40C}AINT')
  await act(page.getByRole('button', { name: 'Run', exact: true }))
  await commandControl(page, 'ls', act, true)
  await act(link(page, 'queue/'))
  await act(link(page, '8c2f.msg'))
  await act(link(page, 'The missing notice'))
  await expect(transcript(page)).toContainText('I keep wondering who sent it.')
  await act(page.getByRole('button', { name: 'Open local hosts, 1 new', exact: true }))
  await expect(link(page, 'Dead Letter')).toHaveAccessibleDescription('postbox-03 New')
  await act(link(page, 'Dead Letter'))
  await recoverNotice(page, act)
  await act(link(page, 'Re: The missing notice'))
  await expect(transcript(page)).toContainText('lists index-09 for the merge record')
  await act(link(page, 'The Index'))
  await act(link(page, 'I spoke to her'))
  await expect(transcript(page)).toContainText('forms we each filled in')
}

async function beginIndex(page: Page, act: Activate) {
  await commandControl(page, 'ls', act, true)
  await act(link(page, 'exports/'))
  await act(link(page, '8c2f-originals.json'))
  await expect(transcript(page)).toContainText('Original identifiers are restricted')
  await act(link(page, 'audit/'))
  await act(link(page, 'identifier-review.txt'))
  await expect(transcript(page)).toContainText('Script profile: Mixed')
  await act(link(page, 'encoding.log'))
  await expect(transcript(page)).toContainText('5 UTF-8 bytes')
  await act(link(page, 'byte-difference.txt'))
  await expect(transcript(page)).toContainText('First different byte offset: 1')
  await act(link(page, 'mail/'))
  await act(link(page, '02-source-records'))
  await expect(transcript(page)).toContainText('Which owner ID will Support get')
  await act(link(page, '8c2f.summary'))
  await commandControl(page, 'reconcile', act)
  await act(page.getByRole('button', { name: 'Run', exact: true }))
  await expect(transcript(page)).toContainText('Protected canonical identifier')
  await act(page.getByRole('button', { name: /Code points/ }))
  await act(page.getByRole('button', { name: 'Code point offset 1, U+0069, i' }))
  await act(link(page, 'Inspect U+0069, i'))
  const latin = transcript(page).getByRole('region', { name: 'Unicode U+0069', exact: true })
  await expect(latin).toContainText('LATIN SMALL LETTER I')
  await act(latin.locator('summary'))
  return latin.getByRole('button', { name: 'Inspect confusable U+0456, Cyrillic' })
}

for (const [width, height] of [
  [375, 812],
  [390, 844],
  [768, 1024],
  [1280, 800],
  [1440, 900],
]) {
  test.describe(`${width} × ${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: width <= 768, isMobile: width <= 600 })

    test('graphically recovers the original registrations', async ({ page, context }, info) => {
      test.setTimeout(60_000)
      const act: Activate = (target) => (width <= 768 ? target.tap() : target.click())
      const capture = async (name: string) => {
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
        expect(await transcript(page).evaluate((el) => el.scrollWidth)).toBe(
          await transcript(page).evaluate((el) => el.clientWidth),
        )
        await page.screenshot({ path: info.outputPath(name + '.png') })
      }
      if (process.env.PLAYWRIGHT_TEST_PREVIEW || width === 390 || width === 1440)
        await openIndexGraphically(page, act)
      else await openCampaign(page, '/?scenario=003-the-index')
      await act(page.getByRole('button', { name: /^Session:/ }))
      await expect(panel(page, 'Session')).toContainText('auditor')
      await capture('01-auditor')
      await act(page.getByRole('button', { name: /^Session:/ }))
      const candidateLink = await beginIndex(page, act)
      await candidateLink.scrollIntoViewIfNeeded()
      await capture('02-confusables')
      const latin = transcript(page).getByRole('region', { name: 'Unicode U+0069', exact: true })
      await act(latin.getByRole('button', { name: 'Inspect confusable U+04CF, Cyrillic' }))
      const wrong = transcript(page).getByRole('region', { name: 'Unicode U+04CF' })
      await expect(wrong).toContainText('D3 8F')
      await act(wrong.getByRole('button', { name: 'Replace', exact: true }))
      await act(page.getByRole('button', { name: 'Run', exact: true }))
      await expect(transcript(page).locator('.terminal-entry').last()).toContainText(
        'Collision detected',
      )
      await act(link(page, '/tools/bucket-8c2f.txt'))
      await expect(transcript(page)).toContainText('Original identifiers: REDACTED')
      await commandControl(page, 'reconstruct', act)
      const aName = page.getByRole('textbox', { name: 'Original name A' })
      const bName = page.getByRole('textbox', { name: 'Original name B' })
      const verify = page.getByRole('button', { name: 'Run', exact: true })
      await expect(aName).toHaveValue('')
      await aName.fill('Mira')
      await bName.fill('M\u04cfra')
      await act(verify)
      await expect(transcript(page)).toContainText(
        'Registration B: spelling differs from the verified source.',
      )
      await capture('03-reconstruction-retry')
      await bName.press('Home')
      await bName.press('ArrowRight')
      await bName.press('Shift+ArrowRight')
      await act(candidateLink)
      const details = transcript(page).getByRole('region', { name: 'Unicode U+0456' })
      await expect(details).toContainText('CYRILLIC SMALL LETTER BYELORUSSIAN-UKRAINIAN I')
      await expect(details).toContainText('D1 96')
      const replace = details.getByRole('button', { name: 'Replace', exact: true })
      if (width < 600) {
        await page.setViewportSize({ width, height: 435 })
        await replace.scrollIntoViewIfNeeded()
        await expect(replace).toBeInViewport({ ratio: 1 })
        await expect(verify).toBeInViewport({ ratio: 1 })
        await expect(aName).toBeInViewport({ ratio: 1 })
        await expect(bName).toBeInViewport({ ratio: 1 })
        await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeInViewport()
        await capture('03-keyboard-height')
      }
      if (width === 1280) {
        await bName.fill('Mra')
        await bName.press('Home')
        await bName.press('ArrowRight')
        await act(details.getByRole('button', { name: 'Insert', exact: true }))
      } else {
        await act(replace)
      }
      await expect(bName).toHaveValue('M\u0456ra')
      await expect(aName).toHaveValue('Mira')
      if (width === 1440) {
        await context.grantPermissions(['clipboard-read', 'clipboard-write'])
        await act(details.getByRole('button', { name: 'Copy notation U+0456' }))
        await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('U+0456')
      }
      if (width < 600) await page.setViewportSize({ width, height })
      await act(verify)
      await expect(transcript(page)).toContainText('Reconstruction verified')
      const complete = page.getByRole('heading', { name: 'The Index · Complete' })
      await expect(complete).toHaveCount(0)
      await act(link(page, '/exports/8c2f-originals.json'))
      await expect(complete).toBeVisible()
      await expect(link(page, 'Inspect U+0456')).toBeVisible()
      await capture('04-originals')
      await act(link(page, 'We have the records'))
      await expect(transcript(page)).toContainText("We'd like to keep both accounts.")
      await capture('05-final-mail')
    })
  })
}

test('completes and replays the redesigned campaign across reloads', async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto('/')
  await page.getByRole('button', { name: 'Read Mira’s request' }).click()
  await expect(transcript(page).getByRole('region', { name: 'Inbox message' })).toBeFocused()
  await expect(page.getByRole('button', { name: /0 of 12 cases complete/ })).toBeVisible()
  await run(page, 'campaign')
  await expect(link(page, 'The Relay')).toBeVisible()
  await expect(link(page, 'The Index')).toHaveCount(0)
  await run(page, 'local scenario 003-the-index')
  await expect(transcript(page)).toContainText('Unknown destination')
  await run(page, 'connect relay-07')
  await run(page, 'login \u{1D40C}AINT')
  await run(page, 'cat /queue/8c2f.msg')
  await run(page, 'local mail missing-notice')
  await expect(transcript(page)).toContainText('I keep wondering who sent it.')
  await page.reload()
  await expect(goalButton(page, 'Complete')).toBeVisible()
  await run(page, 'local scenario 002-dead-letter')
  await expect(session(page)).toHaveAccessibleName(/@postbox-03/)
  const { proofs } = await noticeFixture()
  await run(page, 'route-trial envelope guard,resolve,size E-21')
  await expect(transcript(page)).toContainText('Retained · size 8 UTF-8 bytes')
  await expect(transcript(page)).toContainText('This run · size 4 UTF-8 bytes')
  await run(page, 'restore-notice strip,hold,lookup ' + proofs[0].args[1])
  await expect(transcript(page)).toContainText('diverge from the retained observations')
  await run(page, 'restore-notice ' + proofs[0].args.join(' '))
  await run(page, 'cat /delivered/2917.msg')
  await expect(transcript(page)).toContainText('I think we have the same account')
  await page.reload()
  await expect(session(page)).toHaveAccessibleName(/@postbox-03/)
  await expect(goalButton(page, 'Complete')).toBeVisible()
  await run(page, 'cat /delivered/2917.msg')
  await expect(transcript(page)).toContainText('Scope: 8C2F-2917')
  await run(page, 'logout')
  await run(page, 'restore-notice ' + proofs[1].args.join(' '))
  await expect(transcript(page)).toContainText('Connect to a host first.')
  await run(page, 'connect postbox-03')
  await run(page, 'cat /delivered/2917.msg')
  await expect(transcript(page).locator('.terminal-entry').last()).toContainText('Scope: 8C2F-2917')
  await expect(page.getByRole('heading', { name: 'Dead Letter · Complete' })).toHaveCount(1)
  await run(page, 'local scenario 003-the-index')
  await expect(session(page)).toHaveAccessibleName(/@index-09/)
  await run(page, 'reconcile outsider')
  await expect(transcript(page)).toContainText('No matching collision record')
  await run(page, 'reconcile \u039cira')
  await run(page, 'cat /exports/8c2f-originals.json')
  await expect(transcript(page)).toContainText('Verify the source registrations')
  await run(page, 'reconstruct Mira \u039cira')
  await expect(transcript(page)).toContainText('spelling differs from the verified source')
  await run(page, String.raw`reconstruct Mira M\u000456ra`)
  await run(page, 'cat /exports/8c2f-originals.json')
  await expect(link(page, 'The Backlog')).toBeVisible()
  await run(page, 'local mail we-have-the-records')
  await expect(transcript(page)).toContainText("We'd like to keep both accounts.")
  await page.reload()
  await run(page, 'local scenario 004-the-backlog')
  const { anchor, other } = await queueFixture()
  await run(page, 'recover ' + anchor.id + ' ' + other.id)
  await expect(transcript(page)).toContainText('Verify the printer continuation')
  await run(page, 'queue-view')
  await expect(transcript(page)).toContainText('Skipped by deployed bookmark')
  await run(page, 'resume ' + other.title + ' ' + other.id)
  await expect(transcript(page)).toContainText('does not identify the intake row')
  await run(page, 'resume ' + anchor.title + ' ' + anchor.id)
  const scenario = page.getByRole('combobox', { name: 'Case' })
  await scenario.selectOption('003-the-index')
  await expect(session(page)).toHaveAccessibleName(/@index-09/)
  await scenario.selectOption('004-the-backlog')
  await expect(session(page)).toHaveAccessibleName(/@appeals-04/)
  await page.reload()
  await run(page, 'recover ' + anchor.id + ' ' + other.id)
  await page.reload()
  await run(page, 'cat /outbox/review-handoff.txt')
  await expect(link(page, 'The Handshake')).toBeVisible()
  await session(page).click()
  await page.getByRole('button', { name: 'Restart session' }).click()
  await run(page, 'cat /outbox/review-handoff.txt')
  await expect(transcript(page).locator('.terminal-entry').last()).toContainText(
    'independent review OPEN',
  )
  await expect(page.getByRole('heading', { name: 'The Backlog · Complete' })).toHaveCount(0)
  await page.reload()
  await run(page, 'local scenario 005-the-handshake')
  const { claims } = await brokerFixture()
  const [first, second] = claims
  await run(page, 'lookup intake ' + first.channel)
  await expect(transcript(page).locator('.terminal-entry').last()).toContainText(
    'Candidate handles',
  )
  await run(page, 'bind-consents ' + first.receipt + ' ' + second.receipt)
  await expect(transcript(page)).toContainText(
    'Retrieve both consents before linking the receipts.',
  )
  await run(page, 'fetch-consent ' + first.args.join(' '))
  await expect(transcript(page)).toContainText('Retrieved receipt')
  await page.reload()
  await run(page, 'bind-consents ' + first.receipt + ' ' + first.receipt)
  await expect(transcript(page)).toContainText('Each consent can be attached only once.')
  await run(page, 'fetch-consent ' + second.args.join(' '))
  await run(page, 'bind-consents ' + second.receipt + ' ' + first.receipt)
  await expect(link(page, '/outbox/authorization.txt')).toBeVisible()
  await page.reload()
  await run(page, 'cat /outbox/authorization.txt')
  await expect(link(page, 'The Release')).toBeVisible()
  await page.reload()
  await run(page, 'local scenario 006-the-release')
  await run(page, 'cat /tools/recovery.txt')
  await expect(transcript(page)).toContainText('Count all UTF-8 bytes')
  await run(page, 'verify')
  await expect(transcript(page).locator('.terminal-entry').last()).toContainText(
    'No passing audit preview for the current plan.',
  )
  await run(page, 'commit')
  await expect(transcript(page).locator('.terminal-entry').last()).toContainText(
    'No passing audit preview for the current plan.',
  )
  await expect(goalButton(page, 'In progress')).toBeVisible()
  await run(page, 'preview ' + printRecipe.join(' '))
  await run(page, 'verify')
  await run(page, 'preview CASE,STATE,LABEL egc:5 all uplus')
  await expect(transcript(page)).toContainText('55/48 UTF-8 bytes')
  await page.reload()
  await run(page, 'commit')
  await expect(transcript(page).locator('.terminal-entry').last()).toContainText(
    'Run a passing dry run',
  )
  await run(page, 'preview ' + alternatePrintRecipe.join(' '))
  await run(page, 'verify')
  await page.reload()
  await run(page, 'commit')
  await expect(transcript(page)).toContainText('RECOVERY COMPLETE')
  await expect(page.getByRole('button', { name: 'Goal: Complete', exact: true })).toBeVisible()
  await expect(link(page, 'The Other Side')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Goal: Complete', exact: true })).toBeVisible()
  await session(page).click()
  await page.getByRole('button', { name: 'Restart session' }).click()
  await run(page, 'commit')
  await expect(transcript(page)).toContainText('Transaction already applied.')
  await expect(transcript(page)).toContainText('LABEL=Mіra')
  await expect(transcript(page)).toContainText('CASE=0002917')
  await run(page, 'local mail it-worked')
  await expect(transcript(page)).toContainText('Only mine.')
  await run(page, 'local scenario 007-the-other-side')
  await expect(session(page)).toHaveAccessibleName(/@gateway-12/)
  await run(page, 'deliveries')
  await expect(transcript(page)).toContainText('Owner rejected')
  await run(page, 'retry-delivery GW-2917 strasse.trace.test /archive/GW-2917/Cafe%CC%81')
  await expect(transcript(page).locator('.terminal-entry').last()).toContainText('Owner rejected')
  await page.reload()
  await run(page, 'deliveries')
  await expect(transcript(page).locator('.terminal-entry').last()).toContainText('Owner rejected')
  await run(page, 'retry-delivery GW-2917 xn--strae-oqa.trace.test /archive/GW-2917/Cafe%CC%81')
  await expect(transcript(page)).toContainText('Dispatch confirmed')
  await page.reload()
  await run(page, 'cat /reports/gateway.txt')
  await expect(link(page, 'The Fragments')).toBeVisible()
  await session(page).click()
  await page.getByRole('button', { name: 'Restart session' }).click()
  await run(page, 'cat /reports/gateway.txt')
  const gatewayReport = transcript(page).getByRole('region', { name: 'File /reports/gateway.txt' })
  await expect(gatewayReport).toContainText('Both owner-bound receipts have vault confirmations')
  await expect(transcript(page)).toContainText('49 bytes')
  await expect(
    transcript(page).getByRole('heading', { name: 'The Other Side · Complete' }),
  ).toHaveCount(0)
  await run(page, 'local scenario 008-the-fragments')
  const { marks } = await frameFixture()
  for (const [index, interval] of [...marks].reverse().entries()) {
    await run(page, 'quarantine ' + interval.join(' '))
    if (index === 0) await page.reload()
  }
  await run(page, 'ingest')
  await expect(transcript(page)).toContainText('49 of 49 original bytes · 2 verified ACKs')
  await page.reload()
  await run(page, 'cat /reports/ingestion.txt')
  await expect(link(page, 'The Boundary')).toBeVisible()
  await page.reload()
  await run(page, 'local scenario 009-the-boundary')
  await run(page, 'index-put AR-EU-1842 cafe\\u000301')
  await page.reload()
  await run(page, 'index-put AR-4101 ᲊora')
  await run(page, 'index-verify')
  await expect(transcript(page)).toContainText(
    '5 preserved references · 5 legacy postings · 4 modern postings',
  )
  await page.reload()
  await run(page, 'cat /reports/reconciliation.txt')
  await expect(link(page, 'The Needle')).toBeVisible()
  await run(page, 'local mail archive-item-closed')
  await expect(transcript(page)).toContainText(
    'packet boundaries, lookup versions and exact reference bindings',
  )
  await page.reload()
  await expect(page.getByRole('button', { name: 'Goal: Complete', exact: true })).toBeVisible()
  await run(page, 'local scenario 010-the-needle')
  await run(page, 'tokens QC-10 body uax+02bc.vowel/nfc/fold')
  await expect(transcript(page)).toContainText('Expected client segments')
  await run(page, 'search été uax+0027,2019,02bc.vowel/nfc/fold approved')
  await page.reload()
  await run(page, 'select')
  await expect(transcript(page).locator('.terminal-entry').last()).toContainText('QC-10')
  await run(page, 'search été uax+0027,2019.vowel/nfc/fold approved')
  await run(page, 'select')
  await page.reload()
  await run(page, 'cat /reports/selection.txt')
  await expect(link(page, 'The Mask')).toBeVisible()
  await session(page).click()
  await page.getByRole('button', { name: 'Restart session' }).click()
  await run(page, 'cat /reports/selection.txt')
  await expect(transcript(page)).toContainText('Verified rule')
  await run(page, 'local scenario 011-the-mask')
  await run(page, 'source selected body')
  await expect(transcript(page)).toContainText(
    '0fb5ac99dff724327fb35fa83e100cdb8ea8c2f30973d1d2575ed30786b69dd4',
  )
  for (const [index, edit] of maskEdits.entries()) {
    await run(page, 'patch ' + edit.join(' '))
    if (index === 1) await page.reload()
  }
  await run(page, 'audit')
  await expect(transcript(page)).toContainText('4 approved body ranges · 8 public assets')
  await page.reload()
  await run(page, 'cat /reports/publication.txt')
  await expect(link(page, 'The Parcel')).toBeVisible()
  await session(page).click()
  await page.getByRole('button', { name: 'Restart session' }).click()
  await run(page, 'cat /reports/publication.txt')
  await expect(transcript(page)).toContainText('Public samples preserved')
  await run(page, 'local scenario 012-the-parcel')
  await run(page, 'assets all')
  await expect(transcript(page)).toContainText('pub-08')
  await run(page, 'layout')
  await expect(transcript(page)).toContainText('path-collision')
  await run(page, `place ${parcelMoves[0].join(' ')}`)
  await page.reload()
  await run(page, 'roundtrip')
  await expect(transcript(page)).toContainText('Receiver readback failed for this layout.')
  await run(page, `place ${parcelMoves[1].join(' ')}`)
  await run(page, 'roundtrip')
  await expect(transcript(page)).toContainText(
    '8 source bindings verified on 3 readers · 2 client entry points opened',
  )
  await page.reload()
  await run(page, 'cat /reports/delivery.txt')
  await expect(transcript(page)).toContainText('The Parcel · Complete')
  await page.reload()
  await expect(scenario).toHaveValue('012-the-parcel')
  await expect(page.getByRole('button', { name: /12 of 12 cases complete/ })).toBeVisible()
  await session(page).click()
  await page.getByRole('button', { name: 'Restart session' }).click()
  await run(page, 'cat /reports/delivery.txt')
  await expect(transcript(page)).toContainText('Verified client entry card')
  await run(page, 'local mail')
  await expect(link(page, 'The client team restored the batch')).toHaveCount(1)
  await run(page, 'local scenario 001-the-relay')
  await expect(session(page)).toHaveAccessibleName(/maintenance/)
  await page.getByRole('button', { name: /^Session:/ }).click()
  await page.getByRole('button', { name: 'Restart session' }).click()
  await expect(goalButton(page, 'Completed earlier')).toBeVisible()
  await run(page, 'connect relay-07')
  await run(page, 'login \u{1D40C}AINT')
  await run(page, 'cat /queue/8c2f.msg')
  await expect(page.getByRole('button', { name: 'Goal: Complete', exact: true })).toBeVisible()
  await run(page, 'local mail')
  await expect(
    transcript(page).getByRole('button', { name: 'The missing notice', exact: true }),
  ).toHaveCount(1)
  await expect(
    transcript(page).getByRole('button', { name: 'We have the records', exact: true }),
  ).toHaveCount(1)
  await expect(link(page, 'We have the records')).toHaveAccessibleDescription(
    'we-have-the-records · Mira / Registration 0002917 Unread',
  )
  await run(page, 'local campaign')
  page.once('dialog', (dialog) => dialog.accept())
  await link(page, 'Reset campaign…').click()
  await expect(page.getByRole('heading', { name: 'The Relay' })).toBeVisible()
  await expect(goalButton(page, 'In progress')).toBeVisible()
  await expect(page.getByRole('button', { name: /0 of 12 cases complete/ })).toBeVisible()
  await run(page, 'mail')
  const inbox = transcript(page).locator('.terminal-list').last()
  await expect(inbox.getByRole('button', { name: 'We have the records' })).toHaveCount(0)
  await expect(inbox.getByRole('button', { name: 'A favor' })).toHaveCount(1)
})

test('switches levels in a debug session and keeps the campaign save separate', async ({
  page,
}, info) => {
  test.skip(Boolean(process.env.PLAYWRIGHT_TEST_PREVIEW), 'Requires the development server')
  const saved = await campaignSave(await production.manifest().then(production.campaign), {
    version: 1,
    current: '001-the-relay',
    completed: [],
    delivered: ['favor'],
    read: ['favor'],
  })
  await page.addInitScript(
    ({ key, value }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, value)
    },
    { key: campaignKey, value: saved },
  )
  await openCampaign(page, '/?debug=1&scenario=006-the-release')
  const levels = page.getByRole('combobox', { name: 'Debug level' })
  await expect(levels).toHaveValue('006-the-release')
  await expect(levels.getByRole('option')).toHaveCount(12)
  await run(page, 'cat /plans/8c2f.txt')
  await expect(transcript(page)).toContainText('Rollback snapshot')
  await page.getByRole('textbox', { name: 'Terminal command' }).fill('preview CASE,TXT,ST')
  await page.screenshot({ path: info.outputPath('debug-level-desktop.png') })

  await levels.selectOption('009-the-boundary')
  await expect(levels).toHaveValue('009-the-boundary')
  await expect(transcript(page)).not.toContainText('Rollback snapshot')
  await page.setViewportSize({ width: 390, height: 435 })
  await page.screenshot({ path: info.outputPath('debug-level-compact.png') })
  await levels.selectOption('006-the-release')
  await expect(transcript(page)).toContainText('Rollback snapshot')
  await expect(page.getByRole('textbox', { name: 'Terminal command' })).toHaveValue(
    'preview CASE,TXT,ST',
  )
  expect(await page.evaluate((key) => localStorage.getItem(key), campaignKey)).toBe(saved)

  await openCampaign(page)
  await expect(levels).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'The Relay' })).toBeVisible()
  await run(page, 'local scenario 009-the-boundary')
  await expect(transcript(page)).toContainText('Unknown destination: 009-the-boundary')
})

test('starts a tall briefing at its first line and follows the first command', async ({ page }) => {
  test.skip(Boolean(process.env.PLAYWRIGHT_TEST_PREVIEW), 'Requires the development server')
  await page.setViewportSize({ width: 390, height: 400 })
  await openCampaign(page, '/?debug=1&scenario=003-the-index')
  await expect(
    transcript(page).getByText('Two verified registrations share one account.', { exact: false }),
  ).toBeInViewport({ ratio: 1 })
  await commandControl(page, 'ls', undefined, true)
  await expect(link(page, 'README')).toBeInViewport({ ratio: 1 })
  await link(page, 'exports/').scrollIntoViewIfNeeded()
  await expect(link(page, 'exports/')).toBeInViewport()
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  await page.getByRole('button', { name: 'Goal: In progress' }).click()
  await expect(
    panel(page, 'Goal').getByText('Verify both original registrations', { exact: false }),
  ).toBeInViewport({ ratio: 1 })
})

test('ignores debug mode and direct scenario entry on the built site', async ({ page }) => {
  test.skip(!process.env.PLAYWRIGHT_TEST_PREVIEW, 'Requires the production build')
  await page.goto('/?debug=1&scenario=006-the-release')
  await expect(page.getByRole('heading', { name: 'MONONYM access console' })).toBeVisible()
  await page.getByRole('button', { name: 'Read Mira’s request' }).click()
  await expect(page.getByRole('region', { name: 'Inbox message' })).toBeFocused()
  await expect(page.getByRole('combobox', { name: 'Debug level' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'The Relay' })).toBeVisible()
  await expect(session(page)).toHaveAccessibleName(/Local console/)
  await run(page, 'local scenario 006-the-release')
  await expect(transcript(page)).toContainText('Unknown destination: 006-the-release')
})

test('keeps internal puzzle matrix files off the game server', async ({ page }) => {
  for (const path of [
    '/private/testing/puzzle-regression-matrix.md',
    '/private/testing/recovery-regression-matrix.json',
    '/private/testing/aftermath-regression-matrix.json',
    '/private/plans/007-aftermath.md',
    '/private/plans/018-campaign-wide-redesign.md',
    '/private/gaming.md',
    '/private/testing/parcel-layout.test.ts',
    '/tests/fixtures/puzzle-matrix.json',
    '/tests/fixtures/recovery-matrix.json',
    '/tests/fixtures/aftermath-matrix.json',
  ]) {
    const response = await page.request.get(path, { headers: { Accept: 'application/json' } })
    const expected = process.env.PLAYWRIGHT_TEST_PREVIEW ? [404] : [403, 404]
    expect(expected).toContain(response.status())
  }
})
