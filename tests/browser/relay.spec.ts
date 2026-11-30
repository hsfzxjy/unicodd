import { expect, test, type Page } from '@playwright/test'
import { readProduction } from '../scenario-content'
import { commandControl } from './command-controls'
import { routeFixtures } from './content-routes'
import { skipOpening } from './opening'
import { campaignKey } from '../../src/lib/campaign'

const compatible = '\u{1D40C}AINT'
const terminal = (page: Page) => page.getByRole('log', { name: 'Terminal transcript' })
const link = (page: Page, name: string) =>
  terminal(page).getByRole('button', { name, exact: true }).last()
const contextPanel = (page: Page) => page.locator('#session-details')
const sessionButton = (page: Page) => page.getByRole('button', { name: /^Session:/ })
const goalButton = (page: Page, status: string) =>
  page.getByRole('button', { name: 'Goal: ' + status, exact: true })
const progressButton = (page: Page) => page.getByRole('button', { name: /^Progress:/ })
const incident = (page: Page) =>
  terminal(page).getByRole('region', { name: 'File /queue/8c2f.msg' })
const mail = (page: Page, path?: string) =>
  terminal(page)
    .getByRole('region', { name: path ? 'Mail ' + path : 'Inbox message' })
    .last()
const alias = (page: Page) => page.getByRole('textbox', { name: 'Account alias' })
const cmd = (page: Page) => page.getByRole('textbox', { name: 'Terminal command' })
const inspection = (page: Page, notation: string) =>
  terminal(page)
    .getByRole('region', { name: 'Unicode ' + notation })
    .last()

async function run(page: Page, text: string) {
  const tag = page.getByRole('button', { name: /^Change command:/ })
  if (await tag.count()) {
    await tag.click()
    await page.getByRole('menuitem', { name: 'Edit command name…' }).click()
  }
  await expect(cmd(page)).toBeEditable()
  await cmd(page).fill(text)
  await cmd(page).press('Enter')
}

async function openRelay(page: Page) {
  await skipOpening(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'The Relay' })).toBeVisible()
}

test('plays the entire Relay through graphical actions and restores the session after reload', async ({
  page,
  context,
}, info) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await openRelay(page)
  const panel = contextPanel(page)
  await expect(sessionButton(page)).toHaveAttribute('title', /^Local console/)
  await expect(goalButton(page, 'In progress')).toBeVisible()
  await expect(terminal(page)).toContainText('Local operator session')
  await expect(link(page, 'A favor')).toHaveAccessibleDescription('mira@outside.net Unread')
  await link(page, 'A favor').click()
  await expect(mail(page)).toContainText('Could you see if the original’s there?')
  await expect(link(page, 'A favor')).toHaveAccessibleDescription('mira@outside.net Read')
  await expect(page.getByRole('button', { name: 'Open local inbox', exact: true })).toBeVisible()
  await commandControl(page, 'hosts', undefined, true)
  await link(page, 'relay-07').click()
  await expect(sessionButton(page)).toHaveAttribute('title', /Connected to relay-07.*guest/)
  await commandControl(page, 'ls', undefined, true)
  await link(page, 'queue/').click()
  await link(page, '8c2f.msg').click()
  await expect(terminal(page)).toContainText('Permission denied')
  await expect(incident(page)).toHaveCount(0)
  await link(page, 'README').click()
  await expect(terminal(page)).toContainText('correspondence archive')
  await link(page, 'mail/').click()
  const archives = terminal(page).getByRole('list', { name: '/mail', exact: true })
  await expect(archives.locator('.listing-link')).toHaveText([
    '01-old-consoles',
    '02-login-compatibility',
    '03-maintenance-policy',
  ])
  const archive = archives.getByRole('button', { name: '01-old-consoles', exact: true })
  await expect(archive.locator('.lucide-mail')).toBeVisible()
  await archive.click()
  await expect(archive.locator('.lucide-mail-open')).toBeVisible()
  await expect(mail(page, '/mail/01-old-consoles')).toContainText('different code points')
  await link(page, '02-login-compatibility').click()
  await expect(mail(page, '/mail/02-login-compatibility').getByRole('article')).toHaveCount(2)
  await expect(mail(page, '/mail/02-login-compatibility')).toContainText('Next window.')
  await commandControl(page, 'login')
  await alias(page).fill('MAINT')
  await page.getByRole('button', { name: 'Run', exact: true }).click()
  await expect(terminal(page)).toContainText('Reserved account name')
  await expect(alias(page)).toHaveValue('MAINT')
  await alias(page).fill('AINT')
  await alias(page).press('Home')
  await commandControl(page, 'ls', undefined, true)
  await link(page, 'notes/').click()
  await link(page, 'maintenance-frame.txt').click()
  await expect(terminal(page)).toContainText('6 UTF-16 units')
  await link(page, 'print-samples.txt').click()
  await terminal(page)
    .getByRole('button', { name: /Inspect U\+1D40C/ })
    .click()
  const details = inspection(page, 'U+1D40C')
  await expect(details).toContainText('Uppercase letter')
  await expect(details.getByRole('button', { name: /NFKC: Inspect U\+004D/ })).toBeVisible()
  await details.getByRole('button', { name: 'Copy', exact: true }).click()
  await expect(terminal(page)).toContainText('Copied.')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('\u{1D40C}')
  await details.getByRole('button', { name: 'Insert', exact: true }).click()
  await expect(alias(page)).toHaveValue(compatible)
  expect(await alias(page).evaluate((field: HTMLTextAreaElement) => field.selectionStart)).toBe(2)
  await page.getByRole('button', { name: 'Run', exact: true }).click()
  await expect(terminal(page)).toContainText('Authentication accepted')
  await sessionButton(page).click()
  await expect(panel).toContainText('maintenance')
  await expect(goalButton(page, 'In progress')).toBeVisible()
  await commandControl(page, 'ls', undefined, true)
  await link(page, 'queue/').click()
  await link(page, '8c2f.msg').click()
  await expect(incident(page)).toBeFocused()
  await expect(incident(page)).toBeInViewport({ ratio: 1 })
  await expect(incident(page)).toContainText('independently')
  await expect(page.getByRole('heading', { name: 'The Relay · Complete' })).toBeInViewport({
    ratio: 1,
  })
  await page.screenshot({ path: info.outputPath('incident-desktop.png') })
  await expect(page.getByRole('button', { name: 'Goal: Complete', exact: true })).toBeVisible()
  await commandControl(page, 'clear', undefined, true)
  await expect(terminal(page)).toBeEmpty()
  await expect(panel).toContainText('maintenance')
  await expect(goalButton(page, 'Complete')).toBeVisible()
  await page.getByRole('button', { name: /^Open local inbox/ }).click()
  await expect(link(page, 'A favor')).toHaveAccessibleDescription('favor · mira@outside.net Read')
  await link(page, 'A favor').click()
  await expect(mail(page)).toContainText('Could you see if the original’s there?')
  await commandControl(page, 'logout', undefined, true)
  await expect(panel).toContainText('guest')
  await page.reload()
  await expect(panel).toBeVisible()
  await expect(panel).toContainText('Local console')
  await expect(goalButton(page, 'Complete')).toBeVisible()
  await page.getByRole('button', { name: 'Restart session' }).click()
  await goalButton(page, 'Completed earlier').click()
  const goal = page.getByRole('region', { name: 'Goal', exact: true })
  await expect(goal).toContainText('Completed earlier')
  await page.reload()
  await expect(goal).toBeVisible()
  await expect(goal).toContainText('Completed earlier')
})

test('reaches equivalent states through typed actions in a different exploration order', async ({
  page,
}, info) => {
  await openRelay(page)
  await run(page, 'help')
  await expect(terminal(page)).toContainText('connect <host>')
  await run(page, 'hosts')
  await expect(terminal(page).getByText('Local host directory', { exact: true })).toHaveCount(2)
  await run(page, 'connect missing')
  await expect(terminal(page)).toContainText('Unknown host')
  await run(page, 'connect relay-07')
  await expect(contextPanel(page)).toContainText('relay-07')
  await run(page, 'help')
  const remoteHelp = terminal(page).locator('.command-help').last()
  await expect(remoteHelp.getByText('local help', { exact: true })).toBeVisible()
  await expect(remoteHelp.getByText('local connect <host>', { exact: true })).toBeVisible()
  await expect(remoteHelp).toContainText('Connect to a listed host from the local console.')
  await expect(remoteHelp).toContainText('Show a directory tree on the connected host.')
  await expect(remoteHelp).toContainText('Read a file or archived mail thread.')
  await expect(remoteHelp.getByText('mail [message]', { exact: true })).toHaveCount(0)
  await run(page, 'mail favor')
  await expect(terminal(page)).toContainText('mail runs on the local console')
  await expect(mail(page)).toHaveCount(0)
  await run(page, 'ls /notes')
  await expect(link(page, 'keypad.txt')).toBeVisible()
  await run(page, 'cat notes/keypad.txt')
  await expect(terminal(page)).toContainText('Field terminal')
  await run(page, 'ls /mail')
  await expect(link(page, '03-maintenance-policy')).toBeVisible()
  await run(page, 'cat /mail/03-maintenance-policy')
  await expect(mail(page, '/mail/03-maintenance-policy')).toContainText(
    'We need it to maintain the message queue.',
  )
  const suggestions = page.getByRole('group', { name: 'Command suggestions' })
  const commandTag = page.getByRole('button', { name: /^Change command:/ })
  const menu = page.getByRole('menu', { name: 'Commands' })
  await cmd(page).fill('local ')
  await expect(cmd(page)).toHaveValue('local ')
  await suggestions.getByRole('button', { name: 'local help', exact: true }).click()
  await expect(commandTag).toContainText('local help')
  await commandTag.click()
  await expect(menu.getByRole('menuitemradio', { name: /^local mail \[message\]/ })).toBeVisible()
  await expect(menu.getByRole('menuitemradio', { name: /^local scenario <id>/ })).toBeInViewport()
  await page.screenshot({ path: info.outputPath('scoped-command-menu.png') })
  await menu.getByRole('menuitemradio', { name: /^local connect <host>/ }).click()
  await expect(commandTag).toContainText('local connect')
  await expect(page.getByRole('textbox', { name: 'host', exact: true })).toBeFocused()
  await commandTag.click()
  await menu.getByRole('menuitemradio', { name: /^local help / }).click()
  await expect(page.locator('.composer-argument')).toHaveCount(0)
  await commandTag.press('Enter')
  const localHelp = terminal(page).locator('.terminal-entry').last()
  await expect(localHelp.locator('.prompt-host')).toHaveText('local ›')
  await expect(localHelp.getByText('connect <host>', { exact: true })).toBeVisible()
  await expect(localHelp.getByText('ls [path]', { exact: true })).toHaveCount(0)
  await localHelp.getByRole('button', { name: 'Edit this command' }).click()
  await expect(commandTag).toContainText('local help')
  await commandTag.press('Escape')
  await cmd(page).fill('local ma')
  await suggestions.getByRole('button', { name: 'local mail', exact: true }).click()
  const message = page.getByRole('textbox', { name: 'message', exact: true })
  await message.fill('fa')
  await suggestions.getByRole('button', { name: 'local mail favor', exact: true }).click()
  await message.press('Enter')
  await expect(mail(page)).toContainText('Could you see if the original’s there?')
  await run(page, 'cat "/queue/8c2f.msg"')
  await expect(terminal(page)).toContainText('Permission denied')
  await run(page, 'login')
  await expect(alias(page)).toBeVisible()
  await alias(page).fill('unsent')
  await run(page, 'login "unknown"')
  await expect(terminal(page)).toContainText('Invalid decoded character count')
  await expect(alias(page)).toHaveValue('unknown')
  await alias(page).press('Escape')
  await expect(alias(page)).toHaveCount(0)
  await commandControl(page, 'login')
  await expect(alias(page)).toHaveValue('unknown')
  await run(page, 'inspect \u{1D40C}')
  await expect(inspection(page, 'U+1D40C')).toBeVisible()
  await commandControl(page, 'login')
  await expect(alias(page)).toHaveValue('unknown')
  await run(page, `login "${compatible}"`)
  await expect(contextPanel(page)).toContainText('maintenance')
  await expect(goalButton(page, 'In progress')).toBeVisible()
  await run(page, 'whoami')
  await expect(terminal(page)).toContainText('MAINT · maintenance')
  await run(page, 'cat queue/8c2f.msg')
  await expect(incident(page)).toBeVisible()
  await expect(goalButton(page, 'Complete')).toBeVisible()
  await run(page, 'logout')
  await expect(contextPanel(page)).toContainText('guest')
  await run(page, 'clear')
  await expect(terminal(page)).toBeEmpty()
  await expect(goalButton(page, 'Complete')).toBeVisible()
})

test.describe('Help command editing', () => {
  test.use({ hasTouch: true, isMobile: true })

  test('opens scoped commands from help and restores the previous draft', async ({
    page,
  }, info) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await openRelay(page)
    const references = terminal(page).locator('.command-help')
    const entries = terminal(page).locator('.terminal-entry')
    const tag = page.getByRole('button', { name: /^Change command:/ })
    const runButton = page.getByRole('button', { name: 'Run', exact: true })

    await commandControl(page, 'help')
    await expect(references.last()).toBeFocused()
    const connect = references.last().getByRole('button', { name: 'connect <host>', exact: true })
    await expect(connect).toBeEnabled()
    const localCount = await entries.count()
    await connect.press('Enter')
    const host = page.getByRole('textbox', { name: 'host', exact: true })
    await expect(tag).toHaveText('connect')
    await expect(host).toBeFocused()
    await expect(entries).toHaveCount(localCount)
    await page.screenshot({ path: info.outputPath('local-help-desktop.png') })
    await host.fill('relay-07')
    await host.press('Enter')
    await expect(sessionButton(page)).toHaveAccessibleName(/@relay-07/)

    await page.setViewportSize({ width: 390, height: 435 })
    await run(page, 'help')
    const remoteHelp = references.nth(1)
    const login = remoteHelp.getByRole('button', { name: 'login [alias]', exact: true })
    await login.tap()
    const draft = alias(page)
    await draft.fill('a🧪b')
    await draft.press('Home')
    await draft.press('ArrowRight')
    await draft.press('Shift+ArrowRight')

    const remoteCount = await entries.count()
    await remoteHelp.getByRole('button', { name: 'local help', exact: true }).tap()
    await expect(tag).toHaveText('local help')
    await expect(tag).toBeFocused()
    await expect(entries).toHaveCount(remoteCount)
    await tag.press('Enter')

    const scopedHelp = references.nth(2)
    await expect(scopedHelp).toBeFocused()
    await expect(scopedHelp.getByText('Console controls', { exact: true })).toBeInViewport({
      ratio: 1,
    })
    const localMail = scopedHelp.getByRole('button', { name: 'mail [message]', exact: true })
    await expect(localMail).toHaveAttribute('title', 'Edit local mail')
    const scopedCount = await entries.count()
    await localMail.tap()
    await expect(tag).toHaveText('local mail')
    await expect(page.getByRole('textbox', { name: 'message', exact: true })).toBeFocused()
    await expect(entries).toHaveCount(scopedCount)
    await expect(runButton).toBeInViewport({ ratio: 1 })
    await page.screenshot({ path: info.outputPath('local-help-mobile.png') })

    await login.tap()
    await expect(draft).toBeFocused()
    await expect(draft).toHaveValue('a🧪b')
    expect(
      await draft.evaluate((field: HTMLTextAreaElement) => [
        field.selectionStart,
        field.selectionEnd,
      ]),
    ).toEqual([1, 3])
  })
})

test('shows host and mail alerts and updates read status in existing lists', async ({
  page,
}, info) => {
  await routeFixtures(page)
  await page.goto('/')
  const hosts = (name = 'Open local hosts') => page.getByRole('button', { name, exact: true })
  const inbox = (name = 'Open local inbox') => page.getByRole('button', { name, exact: true })
  const list = terminal(page).locator('.terminal-list').last()
  const row = (label: string) =>
    terminal(page)
      .getByRole('listitem')
      .filter({ has: page.getByRole('button', { name: label, exact: true }) })
      .last()

  await expect(hosts()).toBeVisible()
  await expect(inbox()).toBeVisible()
  await commandControl(page, 'ls', undefined, true)
  await expect(row('index')).toHaveAttribute('data-status', 'Unread')
  await link(page, 'index').click()
  await expect(row('index')).toHaveAttribute('data-status', 'Read')
  const newHosts = hosts('Open local hosts, 1 new')
  const unreadMail = inbox('Open local inbox, 1 unread')
  await expect(newHosts).toBeVisible()
  await expect(unreadMail).toBeVisible()
  await page.screenshot({ path: info.outputPath('title-alerts-desktop.png') })

  await page.setViewportSize({ width: 390, height: 435 })
  await unreadMail.click()
  await expect(list).toBeFocused()
  await expect(row('Fixture delivery')).toHaveAttribute('data-status', 'Unread')
  await expect(row('Fixture delivery').getByRole('button')).toHaveAccessibleDescription(/Unread$/)
  await expect(row('Fixture delivery').locator('.lucide-mail')).toBeVisible()
  await expect(row('Fixture delivery')).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await page.screenshot({ path: info.outputPath('title-alerts-compact.png') })
  await link(page, 'Fixture delivery').click()
  await expect(row('Fixture delivery')).toHaveAttribute('data-status', 'Read')
  await expect(row('Fixture delivery').getByRole('button')).toHaveAccessibleDescription(/Read$/)
  await expect(row('Fixture delivery').locator('.lucide-mail-open')).toBeVisible()
  await expect(row('Fixture delivery')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(inbox()).toBeVisible()

  await newHosts.click()
  await expect(list).toBeFocused()
  await expect(row('annex')).toHaveAttribute('data-status', 'New')
  await expect(row('annex').getByRole('button')).toHaveAccessibleDescription(/New$/)
  await expect(row('annex').locator('.lucide-server')).toBeVisible()
  await link(page, 'annex').click()
  await expect(hosts()).toBeVisible()
  await expect(row('annex').getByRole('button')).toHaveAccessibleDescription(/Visited$/)
  await expect(row('annex')).toHaveAttribute('data-status', 'Visited')
  await link(page, 'index').click()
  await expect(terminal(page)).toContainText('This resource link belongs to shelf')
  await commandControl(page, 'ls', undefined, true)
  await expect(row('document')).toHaveAttribute('data-status', 'Unread')
  await link(page, 'document').click()
  await expect(row('document')).toHaveAttribute('data-status', 'Read')

  await page.reload()
  await commandControl(page, 'ls', undefined, true)
  await expect(row('document')).toHaveAttribute('data-status', 'Read')
  await expect(hosts()).toBeVisible()
  await expect(inbox()).toBeVisible()
  await hosts().click()
  await expect(row('annex')).toHaveAttribute('data-status', 'Visited')
  await link(page, 'shelf').click()
  await commandControl(page, 'ls', undefined, true)
  await expect(row('index')).toHaveAttribute('data-status', 'Read')

  await sessionButton(page).click()
  await page.getByRole('button', { name: 'Restart session' }).click()
  await expect(unreadMail).toBeVisible()
  await commandControl(page, 'ls', undefined, true)
  await expect(row('index')).toHaveAttribute('data-status', 'Unread')

  await page.reload()
  await unreadMail.click()
  await expect(row('Fixture delivery')).toHaveAttribute('data-status', 'Unread')
  await link(page, 'index').click()
  await expect(row('index')).toHaveAttribute('data-status', 'Read')
  await hosts().click()
  await expect(row('annex')).toHaveAttribute('data-status', 'Visited')
  await link(page, 'annex').click()
  await commandControl(page, 'ls', undefined, true)
  await expect(row('document')).toHaveAttribute('data-status', 'Unread')
})

test('invalidates only the updated level and remembers its sign until entry', async ({
  page,
  context,
}, info) => {
  test.setTimeout(45_000)
  await routeFixtures(page, true)
  await skipOpening(page)
  await page.goto('/')
  const selector = page.getByRole('combobox', { name: 'Case' })
  const log = terminal(page)
  await log.waitFor({ timeout: 20_000 })
  const readme = log.getByRole('region', { name: 'File /README' })
  const readmeEntry = log.locator('.terminal-entry').filter({
    has: page.locator('.command-line').filter({ hasText: 'cat /README' }),
  })
  const disclosure = readmeEntry.getByRole('button', { name: 'Toggle command output' })
  const tools = page.getByRole('button', { name: 'Code points', exact: true })
  await run(page, 'connect relay-07')
  await run(page, 'login ' + compatible)
  await run(page, 'cat /README')
  await expect(readme).toContainText('MONONYM Message Services')
  await disclosure.click()
  await cmd(page).fill('login ')
  const draft = String.raw`a🧪é\u000020`
  await alias(page).fill(draft)
  await alias(page).evaluate((field: HTMLTextAreaElement) => {
    field.setSelectionRange(1, 3)
    field.dispatchEvent(new Event('select'))
  })
  await tools.click()
  await selector.selectOption('demo')
  await run(page, 'cat /index')
  await expect(log).toContainText('The annex is available.')
  await run(page, 'local connect annex')
  await expect(contextPanel(page)).toContainText('annex')
  await selector.selectOption('001-the-relay')
  await expect(contextPanel(page)).toContainText('maintenance')
  await expect(alias(page)).toHaveValue(draft)
  await expect(tools).toHaveAttribute('aria-expanded', 'true')
  await expect(disclosure).toHaveAttribute('aria-expanded', 'false')
  await disclosure.click()
  await expect(readme).toContainText('MONONYM Message Services')
  await page.screenshot({ path: info.outputPath('restored-level-desktop.png') })

  await page.reload()
  await expect(contextPanel(page)).toContainText('maintenance')
  await expect(alias(page)).toHaveValue(draft)
  expect(
    await alias(page).evaluate((field: HTMLTextAreaElement) => [
      field.selectionStart,
      field.selectionEnd,
    ]),
  ).toEqual([1, 3])
  await expect(readme).toContainText('MONONYM Message Services')
  await alias(page).press('Alt+ArrowUp')
  const path = page.getByRole('textbox', { name: 'path', exact: true })
  await expect(path).toHaveValue('/README')
  await path.press('Alt+ArrowDown')
  await expect(alias(page)).toHaveValue(draft)
  await page.setViewportSize({ width: 390, height: 435 })
  const runButton = page.getByRole('button', { name: 'Run', exact: true })
  await expect(runButton).toBeInViewport({ ratio: 1 })
  await page.screenshot({ path: info.outputPath('restored-level-compact.png') })
  const session = page.getByRole('button', { name: /^Session:/ })
  await session.click()
  await expect(contextPanel(page)).toBeVisible()
  await expect(runButton).toBeInViewport({ ratio: 1 })
  const saved = () =>
    page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).levels, campaignKey)
  expect(JSON.stringify(await saved())).not.toContain('MONONYM Message Services')

  await selector.selectOption('demo')
  await expect(contextPanel(page)).toContainText('annex')
  await expect(log).toContainText('The annex is available.')
  const before = await saved()
  const routeUpdate = (target: Page) =>
    target.route('**/001-the-relay/files/README.txt', async (route) => {
      const body = await readProduction('scenarios/001-the-relay/files/README.txt')
      await route.fulfill({
        contentType: 'text/plain',
        body: body.toString() + '\nRevision test.\n',
      })
    })
  await routeUpdate(page)
  await page.reload()
  await expect(selector).toHaveValue('demo')
  await expect(selector.locator('option[value="001-the-relay"]')).toContainText('Update')
  await expect(contextPanel(page)).toContainText('annex')
  await expect(log).toContainText('The annex is available.')
  const levels = await saved()
  expect(levels['001-the-relay']).toMatchObject({ update: true })
  expect(levels['001-the-relay'].workspace).toBeUndefined()
  expect(levels.demo.workspace.runtime).toEqual(before.demo.workspace.runtime)
  expect(levels.demo.workspace.journal).toEqual(before.demo.workspace.journal)
  const host = () =>
    log
      .locator('.transcript-list-row')
      .filter({
        has: page.getByRole('button', { name: 'The Relay', exact: true }),
      })
      .last()
  await page.getByRole('button', { name: 'Open local hosts' }).click()
  await expect(host()).toHaveAttribute('data-status', 'Update')
  await page.getByRole('button', { name: /^Goal:/ }).click()
  await expect(
    page.locator('#goal-details').getByRole('button', { name: 'The Relay Update' }),
  ).toBeVisible()
  await page.screenshot({ path: info.outputPath('update-goal-compact.png') })
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.getByRole('button', { name: /^Progress:/ }).click()
  const update = page.locator('#progress-details').getByRole('button', { name: 'The Relay Update' })
  await expect(update).toBeVisible()
  await page.screenshot({ path: info.outputPath('update-progress-desktop.png') })

  const url = page.url()
  await page.close()
  const reopened = await context.newPage()
  await routeFixtures(reopened, true)
  await routeUpdate(reopened)
  await reopened.goto(url)
  const cases = reopened.getByRole('combobox', { name: 'Case' })
  await expect(cases).toHaveValue('demo')
  const pending = reopened
    .locator('#progress-details')
    .getByRole('button', { name: 'The Relay Update' })
  await expect(pending).toBeVisible()
  await pending.click()
  await expect(cases).toHaveValue('001-the-relay')
  await expect(cases.locator('option[value="001-the-relay"]')).toHaveText('The Relay')
  await expect(alias(reopened)).toHaveCount(0)
  await expect(terminal(reopened).locator('.command-echo')).toHaveCount(0)
  await expect(contextPanel(reopened)).toContainText('Local console')
  await reopened.reload()
  await expect(cases.locator('option[value="001-the-relay"]')).toHaveText('The Relay')
  await cases.selectOption('demo')
  await expect(contextPanel(reopened)).toContainText('annex')
  await expect(terminal(reopened)).toContainText('The annex is available.')
})

test('supports history, completion, usage feedback, and IME-safe submission', async ({ page }) => {
  await openRelay(page)
  const field = cmd(page)
  await page.locator('.prompt label').click()
  await expect(field).toBeFocused()
  await field.fill('con')
  await expect(page.getByRole('button', { name: 'connect', exact: true })).toBeVisible()
  await field.press('Escape')
  await expect(page.getByRole('group', { name: 'Command suggestions' })).toHaveCount(0)
  await field.fill('connect r')
  await field.press('Tab')
  const host = page.getByRole('textbox', { name: 'host', exact: true })
  await expect(host).toHaveValue('relay-07')
  await host.press('Enter')
  await expect(contextPanel(page)).toContainText('relay-07')
  await run(page, 'cat')
  const path = page.getByRole('textbox', { name: 'path', exact: true })
  await expect(path).toBeFocused()
  await path.fill('missing')
  await path.press('Enter')
  await expect(terminal(page)).toContainText('No such resource')
  await path.press('Escape')
  await field.fill('draft')
  await field.press('ArrowUp')
  await expect(path).toHaveValue('missing')
  await path.press('Alt+ArrowDown')
  await expect(field).toHaveValue('draft')
  await field.fill('inspect 日')
  await field.evaluate((element) =>
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true })),
  )
  await field.press('Enter')
  await expect(inspection(page, 'U+65E5')).toHaveCount(0)
  await field.evaluate((element) =>
    element.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true })),
  )
  await field.press('Enter')
  await expect(inspection(page, 'U+65E5')).toBeVisible()
})

test('completes relative paths and marks local and remote command echoes', async ({
  page,
}, info) => {
  await openRelay(page)
  await run(page, 'connect relay-07')
  const local = terminal(page).locator('.command-echo').first()
  await expect(local).toContainText('local ›')
  await expect(local).not.toHaveClass(/remote/)
  const field = cmd(page)
  await field.fill('cat notes/k')
  const suggestion = page.getByRole('button', { name: 'cat notes/keypad.txt', exact: true })
  await expect(suggestion).toBeVisible()
  await page.screenshot({ path: info.outputPath('relative-completion.png') })
  await field.press('Tab')
  const path = page.getByRole('textbox', { name: 'path', exact: true })
  await expect(path).toHaveValue('notes/keypad.txt')
  await path.press('Enter')
  await expect(terminal(page)).toContainText('Field terminal')
  const remote = terminal(page).locator('.command-echo.remote').last()
  await expect(remote.locator('.prompt-host')).toHaveText('@relay-07 ›')
  await expect(remote.locator('bdi')).toHaveText('cat notes/keypad.txt')
  await field.fill('ls ./no')
  await page.getByRole('button', { name: 'ls ./notes', exact: true }).click()
  await expect(path).toHaveValue('./notes')
  await path.press('Enter')
  await expect(link(page, 'keypad.txt')).toBeVisible()
  await field.fill('cat /REA')
  await field.press('Tab')
  await expect(path).toHaveValue('/README')
  await path.press('Enter')
  await page.setViewportSize({ width: 390, height: 844 })
  await field.fill('cat ')
  await path.fill('')
  await expect(page.getByRole('button', { name: 'cat README', exact: true })).toBeVisible()
  await page.screenshot({ path: info.outputPath('mobile-relative-completion.png') })
})

test('interprets Unicode escapes in commands and the alias editor', async ({ page }) => {
  const escapedAlias = String.raw`\u01D40CAINT`
  await openRelay(page)
  await run(page, String.raw`inspect \U1F9EA`)
  await expect(inspection(page, 'U+1F9EA')).toBeVisible()
  await run(page, 'connect relay-07')
  await run(page, String.raw`cat \u000052EADME`)
  await expect(terminal(page).getByRole('region', { name: 'File /README' })).toBeVisible()
  await run(page, 'login ' + escapedAlias)
  await expect(contextPanel(page)).toContainText('maintenance')
  await commandControl(page, 'logout', undefined, true)
  await link(page, 'relay-07').click()
  await commandControl(page, 'login')
  const draft = alias(page)
  const submit = page.getByRole('button', { name: 'Run', exact: true })
  await draft.fill(String.raw`\u01F9EA`)
  await draft.selectText()
  await page.getByRole('button', { name: 'Code points', exact: true }).click()
  await page
    .getByRole('form', { name: 'Command composer' })
    .getByRole('button', { name: 'Inspect', exact: true })
    .click()
  await expect(terminal(page).getByRole('region', { name: 'Unicode U+1F9EA' })).toHaveCount(2)
  await draft.fill(String.raw`\u00D800`)
  await submit.click()
  await expect(terminal(page)).toContainText(String.raw`Not a Unicode scalar: \u00D800`)
  await expect(draft).toHaveValue(String.raw`\u00D800`)
  await draft.fill(escapedAlias)
  await submit.click()
  await expect(contextPanel(page)).toContainText('maintenance')
})

test('loads a second authored scenario through the same terminal and handles quoted paths', async ({
  page,
}) => {
  await routeFixtures(page, true)
  await skipOpening(page)
  await page.goto('/')
  const selector = page.getByRole('combobox', { name: 'Case' })
  await run(page, 'mail favor')
  await selector.selectOption('demo')
  await expect(contextPanel(page)).toContainText('shelf')
  const delivery = link(page, 'Fixture delivery')
  await expect(delivery).toHaveCount(0)
  await run(page, 'cat index')
  await expect(terminal(page)).toContainText('The annex is available')
  await delivery.click()
  await expect(mail(page)).toContainText('2026-01-01')
  await expect(mail(page)).toContainText('Fixture event body.')
  await run(page, 'cat /exhibit/sealed')
  await expect(terminal(page)).toContainText('Permission denied: /exhibit/sealed')
  await expect(terminal(page)).not.toContainText('Fixture restricted archive.')
  await run(page, 'login 🧪')
  await expect(contextPanel(page)).toContainText('curator')
  await run(page, 'cat "/exhibit/sample card"')
  await expect(terminal(page)).toContainText('Sample card')
  await run(page, 'local connect annex')
  const arrivals = terminal(page).locator('.arrival')
  await expect(arrivals).toHaveText(['@shelf · visitor', '@annex · visitor'])
  await commandControl(page, 'ls', undefined, true)
  await link(page, 'document').click()
  await expect(goalButton(page, 'Complete')).toBeVisible()
  await page.reload()
  await expect(arrivals).toHaveText(['@shelf · visitor', '@annex · visitor'])
  await expect(contextPanel(page)).toContainText('annex')
  await expect(goalButton(page, 'Complete')).toBeVisible()
  await selector.selectOption('001-the-relay')
  await expect(contextPanel(page)).toContainText('Local console')
  await expect(goalButton(page, 'In progress')).toBeVisible()
})

test('has no standalone puzzle controls on the former content URL', async ({ page }) => {
  const response = await page.request.get('/content/levels/001-the-gate/puzzle.json', {
    headers: { Accept: 'application/json' },
  })
  expect(response.status()).toBe(404)
  await openRelay(page)
  await expect(page.getByRole('heading', { name: 'Verification' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'The Gate' })).toHaveCount(0)
})

test('shows a clickable directory tree and restores it after reload', async ({ page }, info) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await routeFixtures(page)
  await page.goto('/')
  const log = terminal(page)
  const root = log.getByRole('list', { name: '/', exact: true }).last()
  const room = root.getByRole('list', { name: 'reading room/', exact: true })
  const shelf = room.getByRole('list', { name: 'shelf/', exact: true })
  const card = shelf.getByRole('button', { name: 'reference card', exact: true })
  await run(page, 'cat index')
  await run(page, 'ls')
  await expect(root.getByRole('button', { name: 'exhibit/' })).toHaveAccessibleDescription(
    'restricted',
  )
  await expect(root.getByRole('button', { name: 'sealed', exact: true })).toHaveCount(0)
  await expect(card).toHaveAccessibleDescription('Unread')
  await page.screenshot({ path: info.outputPath('directory-tree-desktop.png') })

  await page.setViewportSize({ width: 390, height: 435 })
  await run(page, 'ls')
  await expect(card).toBeInViewport({ ratio: 1 })
  expect(await log.evaluate((el) => el.scrollWidth)).toBe(
    await log.evaluate((el) => el.clientWidth),
  )
  await page.screenshot({ path: info.outputPath('directory-tree-compact.png') })
  await card.press('Enter')
  await expect(
    log.getByRole('region', { name: 'File /reading room/shelf/reference card' }),
  ).toBeVisible()
  await expect(card).toHaveAccessibleDescription('Read')
  await page.reload()
  await expect(card).toHaveAccessibleDescription('Read')

  await root.getByRole('button', { name: 'reading room/', exact: true }).click()
  const subtree = log.getByRole('list', { name: '/reading room', exact: true })
  await expect(subtree.getByRole('list', { name: 'shelf/' }).locator('.listing-link')).toHaveText(
    'reference card',
  )
  await expect(subtree.getByRole('button', { name: 'index', exact: true })).toHaveCount(0)
})

test('reads nested files in place and restores each disclosure and its read state', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await routeFixtures(page)
  await page.goto('/')
  const log = terminal(page)
  await run(page, 'ls')
  const firstTree = log.getByRole('list', { name: '/', exact: true }).first()
  const indexPeak = firstTree.getByRole('button', { name: 'Peak /index', exact: true })
  await indexPeak.press('Enter')
  const index = firstTree.getByRole('region', { name: 'File /index', exact: true })
  await expect(index).toBeVisible()
  await expect(indexPeak).toBeFocused()
  await expect(firstTree).toContainText('The annex is available.')
  await expect(
    firstTree.getByRole('button', { name: 'index', exact: true }),
  ).toHaveAccessibleDescription('Read')
  await expect(log.getByRole('region', { name: 'File /index', exact: true })).toHaveCount(1)
  await indexPeak.press('Enter')
  await expect(indexPeak).toHaveAttribute('aria-expanded', 'false')
  await expect(index).toBeHidden()

  await run(page, 'ls')
  const lastTree = log.getByRole('list', { name: '/', exact: true }).last()
  const path = '/reading room/shelf/reference card'
  const shelf = lastTree.getByRole('list', { name: 'shelf/', exact: true })
  const peak = shelf.getByRole('button', { name: 'Peak ' + path, exact: true })
  const file = shelf.getByRole('region', { name: 'File ' + path, exact: true })
  await expect(peak).toHaveAccessibleDescription('Unread')
  await expect(shelf.getByRole('button', { name: 'reference card', exact: true })).toBeVisible()
  await expect(
    lastTree.getByRole('button', { name: 'Peak /reading room', exact: true }),
  ).toHaveCount(0)

  const draft = 'inspect 🧪e\u0301'
  await cmd(page).fill(draft)
  await cmd(page).evaluate((input: HTMLInputElement) => input.setSelectionRange(8, 10))
  await peak.click()
  await expect(peak).toHaveAccessibleDescription('Read')
  await expect(peak).toHaveAttribute('aria-expanded', 'true')
  await expect(file).toContainText('Sample card')
  await expect(cmd(page)).toBeFocused()
  await expect(cmd(page)).toHaveValue(draft)
  expect(
    await cmd(page).evaluate((input: HTMLInputElement) => [
      input.selectionStart,
      input.selectionEnd,
    ]),
  ).toEqual([8, 10])
  await page.screenshot({ path: info.outputPath('peak-desktop.png') })

  await page.reload()
  await expect(indexPeak).toHaveAttribute('aria-expanded', 'false')
  await expect(file).toBeVisible()
  await expect(peak).toHaveAccessibleDescription('Read')
  await expect(cmd(page)).toHaveValue(draft)
  const listing = log
    .locator('.terminal-entry')
    .filter({ has: page.getByRole('list', { name: 'shelf/', exact: true }) })
  const listingToggle = listing.getByRole('button', { name: 'Toggle command output' })
  await listingToggle.click()
  await expect(file).toBeHidden()
  await page.getByRole('button', { name: 'Earlier reads', exact: true }).press('Enter')
  await page
    .locator('.reads-menu')
    .getByRole('button', { name: new RegExp(path) })
    .press('Enter')
  await expect(file).toBeFocused()
  await expect(listingToggle).toHaveAttribute('aria-expanded', 'true')
  await expect(peak).toHaveAttribute('aria-expanded', 'true')
})

test.describe('Inline reads on touch screens', () => {
  test.use({
    viewport: { width: 390, height: 430 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
  })

  test('checks permissions, keeps inspection interactive, and completes an authorized read', async ({
    page,
  }, info) => {
    await openRelay(page)
    await run(page, 'connect relay-07')
    await run(page, 'ls')
    const log = terminal(page)
    const tree = log.getByRole('list', { name: '/', exact: true })
    const archivedMail = '/mail/01-old-consoles'
    const samples = '/notes/print-samples.txt'
    const peak = (path: string) => tree.getByRole('button', { name: 'Peak ' + path, exact: true })
    const panel = (path: string) =>
      tree
        .locator('li')
        .filter({ has: page.getByRole('button', { name: 'Peak ' + path, exact: true }) })
        .last()
    await peak('/queue/8c2f.msg').tap()
    await expect(panel('/queue/8c2f.msg')).toContainText('Permission denied')
    await expect(incident(page)).toHaveCount(0)
    await peak('/queue/8c2f.msg').tap()
    await expect(peak('/queue/8c2f.msg')).toHaveAttribute('aria-expanded', 'false')

    await peak(archivedMail).tap()
    await expect(panel(archivedMail)).toContainText('different code points')
    await expect(peak(archivedMail)).toHaveAccessibleDescription('Read')
    await peak(samples).tap()
    await expect(peak(samples)).toHaveAttribute('aria-expanded', 'true')
    await panel(samples)
      .getByRole('button', { name: /Inspect U\+1D40C/u })
      .tap()
    await expect(inspection(page, 'U+1D40C')).toContainText('Uppercase letter')
    await expect(peak(archivedMail)).toHaveAttribute('aria-expanded', 'true')
    await peak(archivedMail).tap()
    await peak(samples).tap()
    await peak(samples).tap()
    await expect(panel(samples).getByRole('button', { name: /Inspect U\+1D40C/u })).toBeVisible()
    expect(await log.evaluate((el) => el.scrollWidth)).toBe(
      await log.evaluate((el) => el.clientWidth),
    )
    await page.screenshot({ path: info.outputPath('peak-390x430.png') })
    await page.setViewportSize({ width: 320, height: 360 })
    await peak(samples).scrollIntoViewIfNeeded()
    expect(await log.evaluate((el) => el.scrollWidth)).toBe(
      await log.evaluate((el) => el.clientWidth),
    )
    await page.screenshot({ path: info.outputPath('peak-320x360.png') })
    await page.setViewportSize({ width: 390, height: 430 })

    await run(page, 'login ' + compatible)
    await peak('/queue/8c2f.msg').tap()
    await expect(
      panel('/queue/8c2f.msg').getByRole('region', { name: 'File /queue/8c2f.msg' }),
    ).toBeVisible()
    await expect(
      panel('/queue/8c2f.msg').getByRole('heading', { name: 'The Relay · Complete' }),
    ).toBeVisible()
    await expect(goalButton(page, 'Complete')).toBeVisible()
    await expect(peak('/queue/8c2f.msg')).toHaveAccessibleDescription('Read')
  })
})

test('keeps manual scrollback and safely renders raw command echoes', async ({ page }) => {
  await openRelay(page)
  for (let count = 0; count < 8; count++) await commandControl(page, 'help', undefined, true)
  const log = terminal(page)
  await log.evaluate((element) => {
    element.scrollTop = 0
  })
  const latest = page.getByRole('button', { name: /Latest output/ })
  await expect(latest).toBeVisible()
  await expect(latest).toHaveText('Latest output')
  const text = 'unknown <img> אבג'
  await run(page, text)
  await expect(log).toContainText('Unknown command')
  await expect(latest).toHaveText('Latest output 1 new')
  await expect(latest).toHaveAccessibleDescription('1 command has new output')
  await expect(log.locator('img')).toHaveCount(0)
  const echo = log.locator('.command-echo bdi').filter({ hasText: text })
  await expect(echo).toHaveText(text)
  expect(await echo.evaluate((element) => getComputedStyle(element).unicodeBidi)).toBe('isolate')
  await run(page, 'whoami')
  await expect(latest).toHaveText('Latest output 2 new')
  await expect(latest).toHaveAccessibleDescription('2 commands have new output')
  expect(await log.evaluate((element) => element.scrollTop)).toBe(0)
  await echo.evaluate((element) => {
    const transcript = element.closest('.transcript')!
    const output = element.closest('.terminal-entry')!.querySelector('.entry-output')!
    transcript.scrollTop +=
      output.getBoundingClientRect().top - transcript.getBoundingClientRect().bottom + 5
  })
  await expect(latest).toHaveText('Latest output 1 new')
  await latest.click()
  await expect(latest).toHaveCount(0)
  await run(page, 'whoami')
  await expect(latest).toHaveCount(0)
})

test.describe('mobile Unicode sequence', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true })

  test('wraps long normalization output and inserts the whole sequence by touch', async ({
    page,
  }, info) => {
    await openRelay(page)
    await link(page, 'relay-07').tap()
    await commandControl(page, 'login', (target) => target.tap())
    await alias(page).fill('a🧪b')
    await alias(page).press('Home')
    await alias(page).press('ArrowRight')
    await run(page, 'inspect U+FDFA')
    await commandControl(page, 'login', (target) => target.tap())
    const details = inspection(page, 'U+FDFA')
    const insert = details.getByRole('button', { name: 'Insert NFKC', exact: true })
    await expect(details.getByRole('button', { name: /^NFKC: Inspect / })).toHaveCount(18)
    expect((await insert.boundingBox())?.height).toBeGreaterThanOrEqual(32)
    expect((await insert.boundingBox())?.width).toBeGreaterThanOrEqual(44)
    expect(await terminal(page).evaluate((element) => element.scrollWidth)).toBe(
      await terminal(page).evaluate((element) => element.clientWidth),
    )
    await page.screenshot({ path: info.outputPath('long-inspection.png') })
    await insert.tap()
    await expect(alias(page)).toHaveValue('aصلى الله عليه وسلم🧪b')
  })

  test('keeps the active draft, selection and session layer when resizing', async ({ page }) => {
    await openRelay(page)
    await link(page, 'relay-07').tap()
    await commandControl(page, 'login', (target) => target.tap())
    const input = alias(page)
    await input.fill('a🧪b')
    await input.press('Home')
    await input.press('ArrowRight')
    await input.press('Shift+ArrowRight')
    await page.getByRole('button', { name: /^Session:/ }).tap()
    await page.setViewportSize({ width: 1280, height: 800 })
    await expect(page.locator('.terminal-frame #session-details')).toBeVisible()
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.locator('.terminal-frame #session-details')).toBeVisible()
    await expect(page.locator('.terminal-frame .command-composer')).toBeVisible()
    await expect(input).toHaveValue('a🧪b')
    expect(
      await input.evaluate((field: HTMLTextAreaElement) => [
        field.selectionStart,
        field.selectionEnd,
      ]),
    ).toEqual([1, 3])
  })
})

for (const [width, height] of [
  [375, 812],
  [390, 844],
  [768, 1024],
  [1280, 800],
  [1440, 900],
]) {
  test.describe(`${width} × ${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: width <= 768, isMobile: width <= 600 })
    test('renders the Relay at each step with persistent context and touch actions', async ({
      page,
    }, info) => {
      const capture = async (name: string) => {
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
        expect(
          await page
            .locator('.transcript')
            .evaluate((element) => element.scrollWidth <= element.clientWidth),
        ).toBe(true)
        await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeInViewport({
          ratio: 1,
        })
        await page.screenshot({ path: info.outputPath(name + '.png') })
      }
      const act = async (target: ReturnType<Page['getByRole']>) => {
        if (width <= 768) await target.tap()
        else await target.click()
      }
      const frame = page.getByRole('region', { name: 'Terminal', exact: true })
      const sessionToggle = frame.getByRole('button', { name: /^Session:/ })
      await openRelay(page)
      await expect(contextPanel(page)).toBeHidden()
      await expect(sessionToggle).toHaveAttribute('aria-expanded', 'false')
      const goalToggle = goalButton(page, 'In progress')
      const progressToggle = progressButton(page)
      const titleControls = [
        goalToggle,
        sessionToggle,
        progressToggle,
        frame.getByRole('button', { name: 'UI', exact: true }),
        frame.getByRole('button', { name: /^Open local hosts/ }),
        frame.getByRole('button', { name: /^Open local inbox/ }),
      ]
      const boxes = await Promise.all(titleControls.map((control) => control.boundingBox()))
      for (const [index, control] of titleControls.entries()) {
        await expect(control).toBeInViewport({ ratio: 1 })
        expect(boxes[index]!.y).toBe(boxes[0]!.y)
        if (index) expect(boxes[index]!.x).toBeGreaterThan(boxes[index - 1]!.x)
        const label = control.getByText(
          ['Goal', 'Session', 'Progress', 'UI', 'Hosts', 'Mail'][index],
          {
            exact: true,
          },
        )
        if (width >= 720) await expect(label).toBeVisible()
        else await expect(label).toBeHidden()
      }
      await act(goalToggle)
      const goal = frame.getByRole('region', { name: 'Goal', exact: true })
      await expect(goal).toContainText('In progress')
      await expect(contextPanel(page)).toBeHidden()
      await act(sessionToggle)
      await expect(goal).toBeHidden()
      await expect(goalToggle).toHaveAttribute('aria-expanded', 'false')
      await expect(frame.locator('#session-details')).toBeVisible()
      await contextPanel(page).focus()
      await page.keyboard.press('Escape')
      await expect(contextPanel(page)).toBeHidden()
      await expect(sessionToggle).toBeFocused()
      await capture('01-local')
      await expect(link(page, 'A favor')).toBeInViewport()
      await act(link(page, 'A favor'))
      await expect(mail(page)).toContainText('Could you see if the original’s there?')
      await capture('01-incoming-mail')
      await act(link(page, 'relay-07'))
      await expect(progressButton(page)).toHaveAttribute(
        'title',
        /Incident 8C2F: Maintenance access required/,
      )
      await capture('02-guest')
      await commandControl(page, 'ls', act, true)
      await capture('03-resources')
      await act(link(page, 'README'))
      await capture('04-readme')
      await act(link(page, 'mail/'))
      await act(link(page, '02-login-compatibility'))
      const thread = mail(page, '/mail/02-login-compatibility')
      await expect(
        thread.getByText('Rowan / Directory Team', { exact: true }).first(),
      ).toBeInViewport()
      await capture('04-archive-thread-start')
      await thread.getByText('Next window.', { exact: false }).scrollIntoViewIfNeeded()
      await capture('04-archive-thread-end')
      await commandControl(page, 'ls', act, true)
      await act(link(page, 'queue/'))
      await act(link(page, '8c2f.msg'))
      await capture('05-denied')
      await commandControl(page, 'login', act)
      await expect(alias(page)).toBeInViewport()
      await expect(frame.getByRole('form', { name: 'Command composer' })).toBeVisible()
      await expect(contextPanel(page)).toBeHidden()
      await capture('06-login')
      if (width < 600) {
        await alias(page).focus()
        await page.setViewportSize({ width, height: 435 })
        await expect(alias(page)).toBeInViewport()
        await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeInViewport()
        await page.screenshot({ path: info.outputPath('07-keyboard-space.png') })
        await act(sessionToggle)
        await expect(contextPanel(page)).toBeVisible()
        await expect(contextPanel(page).getByText('guest', { exact: true }).first()).toBeInViewport(
          {
            ratio: 1,
          },
        )
        await capture('07-keyboard-session')
        await act(sessionToggle)
        await page.setViewportSize({ width, height })
      }
      await alias(page).fill('AINT')
      await alias(page).press('Home')
      await commandControl(page, 'ls', act, true)
      await act(link(page, 'notes/'))
      await act(link(page, 'print-samples.txt'))
      await capture('08-keypad')
      await act(terminal(page).getByRole('button', { name: /Inspect U\+1D40C/ }))
      const details = inspection(page, 'U+1D40C')
      await expect(details.getByRole('button', { name: /NFKC: Inspect U\+004D/ })).toBeVisible()
      await capture('09-inspection')
      const insert = details.getByRole('button', { name: 'Insert', exact: true })
      if (width < 600) {
        await page.setViewportSize({ width, height: 435 })
        await page
          .getByRole('region', { name: 'Terminal', exact: true })
          .evaluate((element) => element.scrollIntoView({ block: 'end' }))
        await insert.scrollIntoViewIfNeeded()
        await expect(insert).toBeInViewport({ ratio: 1 })
        await expect(alias(page)).toBeInViewport()
        await page.screenshot({ path: info.outputPath('10-inspection-short-viewport.png') })
        await page.setViewportSize({ width, height })
      }
      await act(insert)
      await expect(alias(page)).toHaveValue(compatible)
      await expect(
        terminal(page)
          .locator('.command-echo bdi')
          .filter({ hasText: /^inspect \u{1D40C}$/u }),
      ).toHaveCount(1)
      await alias(page).fill('MAINT')
      await act(page.getByRole('button', { name: 'Run', exact: true }))
      await expect(terminal(page)).toContainText('Reserved account name')
      await capture('11-rejected')
      await alias(page).fill(compatible)
      await act(page.getByRole('button', { name: 'Run', exact: true }))
      await expect(terminal(page)).toContainText('Authentication accepted')
      await expect(contextPanel(page)).toBeHidden()
      await expect(sessionToggle).toHaveAttribute('title', /Permissions: maintenance/)
      const queue = progressButton(page)
      await expect(queue).toBeInViewport()
      await expect(queue).toHaveAccessibleName(
        'Progress: 1 of 2 case steps complete, 0 of 12 cases complete',
      )
      await expect(queue.getByText('0/12', { exact: true })).toBeInViewport()
      await act(queue)
      const progress = frame.getByRole('region', { name: 'Progress', exact: true })
      const caseMeter = progress.getByRole('progressbar', { name: 'Case steps complete' })
      const steps = progress.getByRole('list', { name: 'Case steps' })
      await expect(caseMeter).toBeInViewport()
      await expect(caseMeter).toHaveJSProperty('value', 1)
      await expect(caseMeter).toHaveJSProperty('max', 2)
      await expect(progress.locator('.case-next')).toHaveText(
        /Last step\s*Read the incident record/,
      )
      await expect(steps.locator('[aria-current=step]')).toContainText('Read the incident record')
      const meter = progress.getByRole('progressbar', { name: 'Campaign cases complete' })
      await expect(meter).toBeInViewport()
      await expect(meter).toHaveJSProperty('value', 0)
      await expect(meter).toHaveJSProperty('max', 12)
      await expect(queue).toHaveAttribute('title', /Record ready to read/)
      await expect(steps.locator('.lucide-check')).toBeVisible()
      await expect(sessionToggle).toHaveAttribute('aria-expanded', 'false')
      await capture('12-progress')
      await act(sessionToggle)
      await expect(progress).toBeHidden()
      await expect(sessionToggle).toHaveAttribute('aria-expanded', 'true')
      await expect(frame.locator('#session-details')).toBeVisible()
      await expect(contextPanel(page)).toContainText('maintenance')
      if (width <= 600) {
        const access = contextPanel(page).getByText('maintenance', { exact: true })
        expect(
          await access.evaluate((element) => {
            const range = document.createRange()
            range.selectNodeContents(element)
            return range.getClientRects().length
          }),
        ).toBe(1)
      }
      await capture('12-maintenance')
      await act(sessionToggle)
      await commandControl(page, 'ls', act, true)
      await act(link(page, 'queue/'))
      await act(link(page, '8c2f.msg'))
      await expect(contextPanel(page)).toBeHidden()
      await expect(queue).toHaveAccessibleName(
        'Progress: 2 of 2 case steps complete, 1 of 12 cases complete',
      )
      await expect(queue.getByText('1/12', { exact: true })).toBeInViewport()
      await expect(
        frame.getByRole('button', { name: 'Goal: Complete', exact: true }),
      ).toBeInViewport()
      await expect(incident(page)).toBeVisible()
      await expect(
        terminal(page).getByRole('heading', { name: 'The Relay · Complete' }),
      ).toBeInViewport()
      await capture('13-complete')
      await act(queue)
      await expect(caseMeter).toHaveJSProperty('value', 2)
      await expect(meter).toHaveJSProperty('value', 1)
      await act(goalButton(page, 'Complete'))
      await expect(frame.getByRole('region', { name: 'Goal', exact: true })).toBeVisible()
      await capture('14-goal')
    })
  })
}
