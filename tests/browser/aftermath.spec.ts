import { releaseHandoff } from '../release-fixture'
import { brokerHandoffs } from '../broker-fixture'
import { frameFixture } from '../frame-fixture'
import { production } from '../scenario-content'
import { seedCampaign } from './campaign-save'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { commandControl } from './command-controls'

const transcript = (page: Page) => page.getByRole('log', { name: 'Terminal transcript' })
const last = (page: Page) => transcript(page).locator('.terminal-entry').last()
const link = (page: Page, name: string) =>
  transcript(page).getByRole('button', { name, exact: true }).last()
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true })
const choice = (page: Page, name: string) => page.getByRole('combobox', { name, exact: true })
const run = (page: Page) => page.getByRole('button', { name: 'Run', exact: true })
const scenario = (page: Page) => page.getByRole('combobox', { name: 'Case' })

async function seedReleaseSave(page: Page) {
  const scenarios = await production.manifest().then(production.campaign)
  const release = scenarios.find(({ id }) => id === '006-the-release')!
  await seedCampaign(page, {
    version: 1,
    current: release.id,
    completed: scenarios.slice(0, 6).map(({ id }) => id),
    delivered: ['it-worked', 'thank-you'],
    read: ['it-worked'],
    handoffs: {
      ...(await brokerHandoffs()),
      [release.id]: await releaseHandoff(release.recovery!.dataset),
    },
  })
}

for (const [width, height] of [
  [1280, 800],
  [390, 844],
]) {
  test.describe('Aftermath · ' + width + 'px', () => {
    test.use({ viewport: { width, height }, isMobile: width < 600, hasTouch: width < 600 })

    test('investigates and retries every stage from a completed release', async ({
      page,
    }, info) => {
      test.setTimeout(60_000)
      const act = (target: Locator) => (width < 600 ? target.tap() : target.click())
      const submit = () => act(run(page))
      const prompt = field(page, 'Terminal command')
      const snap = async (name: string) => {
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
        expect(await transcript(page).evaluate((el) => el.scrollWidth)).toBe(
          await transcript(page).evaluate((el) => el.clientWidth),
        )
        await page.screenshot({ path: info.outputPath(name + '.png') })
      }
      await seedReleaseSave(page)
      await page.goto('/')
      await page.getByRole('region', { name: 'Terminal', exact: true }).waitFor({ timeout: 20_000 })
      await expect(scenario(page)).toHaveValue('006-the-release')
      await commandControl(page, 'local campaign', act, true)
      await act(link(page, 'The Other Side'))
      await expect(scenario(page)).toHaveValue('007-the-other-side')
      await commandControl(page, 'ls', act, true)
      await act(link(page, 'outbox/'))
      await act(link(page, 'contracts.txt'))
      await expect(last(page)).toContainText('U+0065 U+0301')
      const contract = await last(page).innerText()
      const authority = /Source authority: (straße\S+)/u.exec(contract)?.[1]
      const exactPath = /GW-2917 resource: (\S+)/u.exec(contract)?.[1]
      if (!authority || !exactPath)
        throw new Error('Expected separate authority and resource evidence.')
      expect(exactPath.endsWith('Cafe\u0301')).toBe(true)

      await commandControl(page, 'deliveries', act, true)
      await expect(last(page)).toContainText('A1')
      await expect(last(page)).toContainText('B1')
      await expect(last(page)).toContainText('B2')
      await expect(last(page)).toContainText('Resource miss')
      await last(page).locator('.report-row').filter({ hasText: /B2/u }).scrollIntoViewIfNeeded()
      await snap('01-gateway-ledger')

      await commandControl(page, 'resolve', act)
      const url = field(page, 'Destination URL')
      const secondUrl = 'https://' + authority + exactPath
      await url.fill(secondUrl)
      await submit()
      await expect(last(page)).toContainText('endpoint is assigned to a different owner')
      await expect(url).toHaveValue(secondUrl)
      await choice(page, 'Host profile').selectOption('nontransitional')
      await submit()
      await expect(last(page)).toContainText('xn--strae-oqa.trace.test')
      await expect(last(page)).toContainText('endpoint and resource match')
      await snap('01-gateway')
      await commandControl(page, 'retry-delivery', act)
      const receipt = field(page, 'Receipt ID')
      const target = field(page, 'Authority')
      const resource = field(page, 'Resource path')
      for (const input of [receipt, target, resource]) await expect(input).toHaveValue('')
      await receipt.fill('GW-2917')
      await target.fill('strasse.trace.test')
      await resource.fill(exactPath)
      await submit()
      await expect(last(page)).toContainText('Owner rejected')
      await expect(last(page)).toContainText('Resource unchecked')
      await expect(resource).toHaveValue(exactPath)
      await target.fill(authority)
      await resource.fill('/archive/GW-2917/Café')
      await submit()
      await expect(last(page)).toContainText('Owner accepted')
      await expect(last(page)).toContainText('Resource miss')
      if (width < 600) await page.setViewportSize({ width, height: 435 })
      await expect(run(page)).toBeInViewport({ ratio: 1 })
      await snap('01-gateway-retry')
      if (width < 600) await page.setViewportSize({ width, height })
      await page.reload()
      await expect(receipt).toHaveValue('GW-2917')
      await expect(resource).toHaveValue('/archive/GW-2917/Café')
      await resource.fill(exactPath)
      await submit()
      await expect(last(page)).toContainText('application ingestion pending')
      const dispatch = transcript(page).getByRole('heading', { name: 'Both destinations verified' })
      await expect(dispatch).toBeVisible()
      const gatewayComplete = transcript(page).getByRole('heading', {
        name: 'The Other Side · Complete',
      })
      await expect(gatewayComplete).toHaveCount(0)
      await page.reload()
      await expect(scenario(page)).toHaveValue('007-the-other-side')
      await expect(dispatch).toHaveCount(1)
      await expect(link(page, '/reports/gateway.txt')).toBeVisible()
      await act(link(page, '/reports/gateway.txt'))
      await expect(gatewayComplete).toBeVisible()
      await expect(last(page)).toContainText(
        'Gateway reconciliation filed. Application ingestion is still pending.',
      )
      await snap('01-gateway-filed')
      await act(link(page, 'The Fragments'))
      await expect(scenario(page)).toHaveValue('008-the-fragments')
      const progress = page.getByRole('button', { name: /^Progress:/ })
      await expect(progress).toHaveAttribute(
        'title',
        /Application acknowledgments: Payload verification pending/,
      )
      await expect(progress).toHaveAccessibleName(/0 of 2 case steps complete/)
      const ingestionPath = '/reports/ingestion.txt'
      const ingestion = transcript(page).getByRole('region', { name: 'File ' + ingestionPath })
      const fragmentsComplete = transcript(page).getByRole('heading', {
        name: 'The Fragments · Complete',
      })
      const readIngestion = async () => {
        const prompt = field(page, 'Terminal command')
        await prompt.fill('cat ' + ingestionPath)
        await prompt.press('Enter')
      }
      await readIngestion()
      await expect(last(page)).toContainText(
        'Ingestion report unavailable until both application acknowledgments and malformed-frame handling pass verification.',
      )
      await expect(ingestion).toHaveCount(0)
      await expect(fragmentsComplete).toHaveCount(0)

      const {
        marks: [first, second],
      } = await frameFixture()
      await commandControl(page, 'capture', act)
      await submit()
      await expect(last(page)).toContainText('0..32 of 49 bytes')
      await commandControl(page, 'capture', act)
      await field(page, 'Byte count').fill('64')
      const offset = field(page, 'Byte offset')
      await offset.fill('0')
      await offset.evaluate((el: HTMLTextAreaElement) => {
        el.focus()
        el.setSelectionRange(0, 1)
      })
      await act(link(page, 'Use offset 14 for byte E2'))
      await expect(offset).toHaveValue('14')
      await expect
        .poll(() =>
          offset.evaluate((el: HTMLTextAreaElement) => [el.selectionStart, el.selectionEnd]),
        )
        .toEqual([2, 2])
      await submit()
      await expect(last(page)).toContainText('14..49 of 49 bytes')

      await commandControl(page, 'frame-check', act)
      const prefix = field(page, 'Prefix offset')
      await act(prefix)
      await act(link(page, `Use offset ${first[0]} for byte 00`))
      await expect(prefix).toHaveValue(first[0])
      await submit()
      await expect(last(page)).toContainText('Invalid UTF-8')
      await expect(last(page)).toContainText('Payload SHA-256')

      const end = field(page, 'Exclusive end or clear')
      await commandControl(page, 'quarantine', act)
      await prefix.fill(first[0])
      await end.fill(String(Number(first[1]) - 1))
      if (width < 600) await page.setViewportSize({ width, height: 435 })
      await expect(run(page)).toBeInViewport({ ratio: 1 })
      await submit()
      await expect(last(page)).toContainText('The mark must cover one complete invalid frame')
      await expect(prefix).toHaveValue(first[0])
      await end.fill(first[1])
      await submit()
      await expect(last(page)).toContainText('Marked for quarantine')
      if (width < 600) await page.reload()
      await commandControl(page, 'ingest', act, true)
      await expect(last(page)).toContainText(`${second[0]} of 49 original bytes · 1 verified ACK`)
      await expect(last(page)).toContainText(`Unmarked invalid frame at prefix ${second[0]}`)
      await expect(progress).toHaveAccessibleName(/0 of 2 case steps complete/)
      await commandControl(page, 'quarantine', act)
      await prefix.fill(second[0])
      await end.fill(second[1])
      await submit()
      await expect(last(page)).toContainText('Marked for quarantine')
      await commandControl(page, 'ingest', act, true)
      await expect(last(page)).toContainText('49 of 49 original bytes · 2 verified ACKs')
      await expect(progress).toHaveAttribute(
        'title',
        /Application acknowledgments: Both payloads match the ledger/,
      )
      await expect(progress).toHaveAccessibleName(/1 of 2 case steps complete/)
      await expect(progress).toHaveAttribute('title', /Next step · Read the ingestion report/)
      await expect(
        last(page).getByRole('heading', { name: 'Receiver acknowledgments verified' }),
      ).toBeInViewport()
      await expect(last(page)).toContainText('Original bytes [23,25)')
      await link(page, 'Use offset 23 for byte E2').scrollIntoViewIfNeeded()
      await snap('02-receiver')
      if (width < 600) await page.setViewportSize({ width, height: 430 })
      await act(link(page, ingestionPath))
      await expect(ingestion).toBeFocused()
      await expect(ingestion.locator('.file-path')).toBeInViewport({ ratio: 1 })
      await expect(ingestion.locator('.resource-text')).toHaveText(
        'APPLICATION INGESTION / LINK 07\n\n' +
          'The application stored both correlated ACKs and retained malformed frames in quarantine. ' +
          'The source receipts and dispatch evidence are attached to the archival batch.',
      )
      await snap('03-ingestion-start')
      await expect(fragmentsComplete).toBeInViewport({ ratio: 1 })
      const filed = last(page)
      const evidence = filed.getByRole('list', { name: 'Report' })
      await expect(evidence).toContainText('Retained in quarantine')
      await expect(evidence).toContainText('49 of 49 original bytes')
      expect(await filed.locator('[data-closeout="case"] + .terminal-report').count()).toBe(1)
      await link(page, 'The Boundary').scrollIntoViewIfNeeded()
      await expect(link(page, 'The Boundary')).toBeInViewport({ ratio: 1 })
      await expect(link(page, 'Legacy archive import review')).toBeInViewport({ ratio: 1 })
      await snap('04-ingestion-completion')
      await readIngestion()
      await expect(ingestion).toHaveCount(2)
      await expect(fragmentsComplete).toHaveCount(1)
      await expect(
        transcript(page).getByRole('button', { name: 'Legacy archive import review', exact: true }),
      ).toHaveCount(1)
      if (width < 600) await page.setViewportSize({ width, height })
      await act(link(page, 'The Boundary'))
      await expect(scenario(page)).toHaveValue('009-the-boundary')

      await commandControl(page, 'index-view', act)
      await expect(choice(page, 'Reader')).toHaveValue('modern')
      await submit()
      await expect(last(page)).toContainText('Current modern candidate')
      await expect(last(page)).toContainText('café')
      await commandControl(page, 'index-view', act)
      await choice(page, 'Reader').selectOption('legacy')
      await submit()
      await expect(last(page)).toContainText('Frozen legacy postings')
      await expect(last(page)).toContainText('Native identifier ineligible')

      await commandControl(page, 'identifier', act)
      const label = field(page, 'Original label')
      await label.fill('Ᲊora')
      await label.dispatchEvent('compositionstart')
      await label.dispatchEvent('keydown', { key: 'Enter', code: 'Enter', isComposing: true })
      await expect(label).toHaveValue('Ᲊora')
      await label.dispatchEvent('compositionend', { data: 'Ᲊora' })
      await submit()
      await expect(last(page)).toContainText('unassigned')
      await commandControl(page, 'identifier', act)
      await label.fill(String.raw`\u001C89ora`)
      await choice(page, 'Unicode version').selectOption('18.0')
      await submit()
      await expect(last(page)).toContainText('XID_Start true')

      await expect(last(page)).toContainText('Default full fold')
      await commandControl(page, 'index-put', act)
      const record = field(page, 'Record ID')
      const key = field(page, 'Posting key')
      await expect(record).toHaveValue('')
      await expect(key).toHaveValue('')
      await record.fill('AR-4101')
      await key.fill('ᲊora')
      await submit()
      await expect(last(page)).toContainText('Now empty')
      const merged = last(page).getByRole('listitem').filter({ hasText: 'Current posting' })
      await expect(merged).toContainText('AR-4101')
      await expect(merged).toContainText('AR-4102')
      await page.reload()
      await commandControl(page, 'index-verify', act, true)
      await expect(last(page)).toContainText(
        'The modern candidate has unexpected or missing postings.',
      )
      await expect(last(page)).toContainText('AR-EU-1842')
      await expect(
        last(page).getByRole('listitem').filter({ hasText: 'Unexpected association' }),
      ).toContainText('U+00E9')
      await expect(
        last(page).getByRole('listitem').filter({ hasText: 'Missing association' }),
      ).toContainText('U+0301')
      await expect(last(page)).not.toContainText('Unexpected associationAR-4101')
      if (width < 600) await page.setViewportSize({ width, height: 435 })
      await commandControl(page, 'index-put', act)
      await record.fill('AR-EU-1842')
      await key.fill('cafe\u0301')
      await expect(run(page)).toBeInViewport({ ratio: 1 })
      await snap('03-bridge-key')
      await submit()
      await expect(last(page)).toContainText('cafe\u0301')
      if (width < 600) await page.setViewportSize({ width, height })
      await commandControl(page, 'index-verify', act, true)
      await expect(last(page)).toContainText(
        '5 preserved references · 5 legacy postings · 4 modern postings',
      )
      await expect(
        last(page).getByRole('heading', { name: 'Archive references verified' }),
      ).toBeInViewport()
      const reportLink = link(page, '/reports/reconciliation.txt')
      if (width < 600)
        expect(
          await reportLink.locator('bdi').evaluate((label) => {
            const range = document.createRange()
            range.selectNodeContents(label)
            return range.getClientRects().length
          }),
        ).toBe(1)
      await snap('03-bridge')
      await act(reportLink)
      await expect(
        last(page).getByRole('heading', { name: 'The Boundary · Complete' }),
      ).toBeVisible()
      await page.reload()
      await expect(scenario(page)).toHaveValue('009-the-boundary')
      await commandControl(page, 'local campaign', act, true)
      await expect(last(page)).toContainText('The Needle')

      const path = '/reports/reconciliation.txt'
      await prompt.fill('cat ' + path)
      await prompt.press('Enter')
      const report = last(page).getByRole('list', { name: 'Report' })
      await expect(report).toContainText('15.1.0 retained')
      await expect(report.getByRole('listitem').filter({ hasText: 'ar_4101' })).toContainText(
        'owner-4101',
      )
      const evidenceText = await report.innerText()
      for (let index = 0; index < 81; index++) {
        await prompt.fill('whoami')
        await prompt.press('Enter')
      }
      await expect(transcript(page).getByRole('region', { name: 'File ' + path })).toHaveCount(0)
      await act(page.getByRole('button', { name: 'Earlier reads', exact: true }))
      await act(page.getByRole('button', { name: path + ' @bridge-14', exact: true }))
      const recalled = page.getByRole('region', { name: 'Earlier read', exact: true })
      expect(await recalled.getByRole('list', { name: 'Report' }).innerText()).toBe(evidenceText)
      await expect(recalled.getByRole('heading')).toHaveCount(0)
      if (width === 390) {
        await page.setViewportSize({ width, height: 430 })
        const row = recalled.locator('.report-row').last()
        await row.evaluate((el) => {
          const log = el.closest('.transcript')!
          log.scrollTop += el.getBoundingClientRect().top - log.getBoundingClientRect().top - 12
        })
        const position = () => row.evaluate((el) => el.getBoundingClientRect().top)
        const before = await position()
        await act(page.getByRole('button', { name: 'Back to work', exact: true }))
        await act(page.getByRole('button', { name: 'Earlier reads', exact: true }))
        await page.getByRole('button', { name: path + ' @bridge-14', exact: true }).press('Enter')
        await expect(recalled.getByRole('list', { name: 'Report' })).toBeFocused()
        expect(Math.abs((await position()) - before)).toBeLessThanOrEqual(1)
      }
    })
  })
}
