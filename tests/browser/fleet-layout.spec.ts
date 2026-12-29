import { expect, test } from '@playwright/test'
import { stages } from '../../src/crossing/stages'

for (const viewport of [
  { width: 320, height: 568 },
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
]) {
  test(
    'Fleet selections do not shift the harbour at ' + viewport.width + 'x' + viewport.height,
    async ({ browser }) => {
      test.skip(!!process.env.PLAYWRIGHT_TEST_PREVIEW, 'Development-only navigation')
      test.setTimeout(120_000)
      const page = await browser.newPage({
        viewport,
        hasTouch: true,
        isMobile: viewport.width < 500,
      })
      await page.goto('/')
      await expect(page.getByRole('button', { name: 'Take the watch' })).toBeVisible()
      const layout = () =>
        page.locator('.harbour').evaluate((e) => ({
          top: e.getBoundingClientRect().top,
          height: e.getBoundingClientRect().height,
          piers: [...e.querySelectorAll('.pier')].map((p) => p.getBoundingClientRect().top),
          feedback: document.querySelector('.feedback')!.getBoundingClientRect().height,
          scroll: window.scrollY,
          documentHeight: document.documentElement.scrollHeight,
        }))
      for (const [index, stage] of stages.entries()) {
        if (!stage.fleet) continue
        await page.evaluate(
          (i) => sessionStorage.setItem('unicodd.crossing.dev-preview', String(i)),
          index,
        )
        await page.reload()
        await expect(page.getByRole('heading', { name: stage.name, exact: true })).toBeVisible()
        const piers = page.locator('[data-fleet]')
        for (let i = 0; i < stage.fleet.piers.length; i++) {
          const boat = piers.nth(i).locator('[data-boat]').first()
          if (!(await boat.count())) continue
          const before = await layout()
          if (viewport.width < 500)
            expect
              .soft(before.documentHeight, stage.name + ' vertical overflow')
              .toBeLessThanOrEqual(viewport.height + 1)
          await boat.tap()
          await expect(piers.nth(i)).toHaveAttribute('aria-pressed', 'true')
          const after = await layout()
          expect.soft(after, stage.name + ' pier ' + i).toEqual(before)
          await piers.nth(i).locator('.name').tap()
          await expect(piers.nth(i)).toHaveAttribute('aria-pressed', 'false')
          expect.soft(await layout(), stage.name + ' deselect ' + i).toEqual(before)
        }
      }
      await page.close()
    },
  )
}
