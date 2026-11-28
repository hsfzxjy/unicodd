import type { Page } from '@playwright/test'
import { campaignKey, type CampaignSnapshot } from '../../src/lib/campaign'
import { campaignSave } from '../campaign-save'
import { production } from '../scenario-content'

export async function seedCampaign(page: Page, snapshot: CampaignSnapshot) {
  const scenarios = await production.manifest().then(production.campaign)
  await page.addInitScript(
    ({ key, value }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, value)
    },
    { key: campaignKey, value: await campaignSave(scenarios, snapshot) },
  )
}
