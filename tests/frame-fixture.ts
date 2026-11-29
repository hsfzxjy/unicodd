import type { Handoff, RecoveryRequest } from '../src/lib/recovery'
import { releaseHandoff, releaseFixture } from './release-fixture'
import { dispatchHandoff } from './delivery-fixture'
import { engine, production } from './scenario-content'

export async function frameFixture(prior?: Extract<Handoff, { kind: 'dispatch' }>) {
  const entries = await production.manifest()
  const scenario = await production.scenario(entries.find(({ id }) => id === '008-the-fragments')!)
  const dataset = scenario.recovery!.dataset
  if (dataset.kind || dataset.exercise?.kind !== 'frame-recovery')
    throw new Error('Expected the authored receiver fixture.')
  prior ??= await dispatchHandoff(await releaseHandoff((await releaseFixture()).dataset))
  const legacy = { ...dataset, exercise: undefined }
  const framed = await engine.runRecovery({
    version: 1,
    dataset: legacy,
    command: 'deframe',
    args: ['be', 'strict', 'quarantine', 'raw', 'network'],
    prior,
  })
  if (!framed.ok || framed.value.handoff?.kind !== 'ingestion')
    throw new Error('Could not derive the independent frame reference.')
  const reference = framed.value.handoff
  const marks = reference.evidence.frames
    .filter(({ disposition }) => disposition.kind === 'quarantined')
    .map(({ offset, payload }) => [String(offset), String(offset + 2 + payload.length)] as const)
  const scope = prior
  async function run(
    command: RecoveryRequest['command'],
    args: string[] = [],
    options?: Partial<RecoveryRequest>,
  ) {
    const result = await engine.runRecovery({
      version: 1,
      dataset,
      command,
      args,
      prior: scope,
      ...options,
    })
    if (!result.ok) throw new Error(result.error.message)
    return result.value
  }
  return { scenario, dataset, prior: scope, reference, marks, run }
}
