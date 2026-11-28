import { createCampaign, type CampaignSnapshot } from '../src/lib/campaign'
import type { Handoff, RecoveryContext, RecoveryDataset } from '../src/lib/recovery'
import type { Scenario } from '../src/lib/scenario'
import { engine } from './scenario-content'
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

export async function releaseHandoff(dataset: RecoveryDataset): Promise<Handoff> {
  let context: RecoveryContext | undefined
  for (const [command, args] of [
    ['prepare', ['registration', 'preserve']],
    ['preview', ['grapheme', '4', 'isolate', 'escape']],
    ['verify', []],
    ['commit', []],
  ] as const) {
    const result = await engine.runRecovery({
      version: 1,
      dataset,
      command,
      args: [...args],
      context,
      direct: true,
    })
    if (!result.ok) throw new Error(result.error.message)
    if (!result.value.solved) throw new Error(`Could not prepare the fixture using ${command}.`)
    if (result.value.handoff?.kind === 'release') return result.value.handoff
    context = result.value.context
  }
  throw new Error('The fixture needs a verified release handoff.')
}
