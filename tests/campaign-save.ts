import { createCampaign, type CampaignSnapshot } from '../src/lib/campaign'
import type { Scenario } from '../src/lib/scenario'
import { noticeCase, noticeFixture } from './notice-fixture'

export async function campaignSave(scenarios: readonly Scenario[], snapshot: CampaignSnapshot) {
  if (snapshot.completed.includes(noticeCase) && !snapshot.handoffs?.[noticeCase]) {
    const { proofs } = await noticeFixture()
    snapshot = { ...snapshot, handoffs: { ...snapshot.handoffs, [noticeCase]: proofs[0].handoff } }
  }
  let value = ''
  createCampaign(
    scenarios,
    { getItem: () => null, setItem: (_, text) => (value = text) },
    undefined,
    snapshot,
  )
  return value
}
