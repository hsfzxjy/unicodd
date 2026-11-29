import type { Handoff } from '../src/lib/recovery'
import { engine, production } from './scenario-content'

export const retryArguments = ['GW-2917', 'straße.trace.test', '/archive/GW-2917/Cafe\u0301']

export async function deliveryFixture() {
  const entries = await production.manifest()
  const scenario = await production.scenario(entries.find(({ id }) => id === '007-the-other-side')!)
  const dataset = scenario.recovery!.dataset
  if (dataset.kind || dataset.exercise?.kind !== 'delivery-ledger')
    throw new Error('Expected the authored delivery ledger.')
  return { scenario, dataset }
}

export async function dispatchHandoff(prior: Handoff) {
  const { dataset } = await deliveryFixture()
  const result = await engine.runRecovery({
    version: 1,
    dataset,
    command: 'retry-delivery',
    args: retryArguments,
    prior,
  })
  if (!result.ok || result.value.handoff?.kind !== 'dispatch')
    throw new Error('Could not produce the receiver fixture dispatch.')
  return result.value.handoff
}
