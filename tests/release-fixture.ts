import { createCampaign } from '../src/lib/campaign'
import type { Handoff, RecoveryContext, RecoveryDataset } from '../src/lib/recovery'
import type { Scenario } from '../src/lib/scenario'
import { brokerHandoffs } from './broker-fixture'
import { engine, production } from './scenario-content'

export const releaseCase = '006-the-release'
export const printRecipe = ['ID,TXT,ST', 'egc:5', 'all', 'uplus'] as const
export const alternatePrintRecipe = ['LABEL,ST,CASE', 'egc:6', 'rtl', 'braced'] as const

export async function releaseFixture() {
  const entry = (await production.manifest()).find(({ id }) => id === releaseCase)!
  const scenario = await production.scenario(entry)
  const dataset = scenario.recovery?.dataset
  if (!dataset || dataset.kind || dataset.exercise?.kind !== 'audit-layout')
    throw new Error('Expected the active audit layout fixture.')
  return { scenario, dataset }
}

export async function releaseCampaign(scenarios: readonly Scenario[]) {
  const approvals = (await brokerHandoffs())['005-the-handshake']
  return createCampaign(scenarios, undefined, undefined, {
    version: 1,
    current: releaseCase,
    discovered: [releaseCase],
    completed: [],
    delivered: [],
    read: [],
    priorHandoffs: { [releaseCase]: approvals },
  })
}

export async function releaseHandoff(dataset: RecoveryDataset, prior?: Handoff) {
  prior ??= (await brokerHandoffs())['005-the-handshake']
  let context: RecoveryContext | undefined
  for (const [command, args] of [
    ['preview', printRecipe],
    ['verify', []],
    ['commit', []],
  ] as const) {
    const result = await engine.runRecovery({
      version: 1,
      dataset,
      command,
      args: [...args],
      context,
      prior,
    })
    if (!result.ok) throw new Error(result.error.message)
    if (!result.value.solved)
      throw new Error(`Could not earn ${command}: ${JSON.stringify(result.value.checks)}`)
    if (result.value.handoff?.kind === 'release') return result.value.handoff
    context = result.value.context
  }
  throw new Error('Expected the verified release receipt.')
}
