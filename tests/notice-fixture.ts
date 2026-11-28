import type { Handoff } from '../src/lib/recovery'
import { engine, production } from './scenario-content'

export const noticeCase = '002-dead-letter'

export function stageOrders([a, b, c]: [string, string, string]) {
  return [
    [a, b, c],
    [a, c, b],
    [b, a, c],
    [b, c, a],
    [c, a, b],
    [c, b, a],
  ].map((stages) => stages.join(','))
}

async function findNoticeProofs() {
  const entry = (await production.manifest()).find(({ id }) => id === noticeCase)!
  const scenario = await production.scenario(entry)
  const dataset = scenario.recovery?.dataset
  if (dataset?.kind !== 'notice-replay') throw new Error('Expected the standalone notice fixture.')
  const proofs: { args: [string, string]; handoff: Extract<Handoff, { kind: 'notice' }> }[] = []
  for (const header of stageOrders(['hold', 'strip', 'lookup'])) {
    for (const envelope of stageOrders(['size', 'guard', 'resolve'])) {
      const args: [string, string] = [header, envelope]
      const result = await engine.runRecovery({
        version: 1,
        dataset,
        command: 'restore-notice',
        args,
        noticeScope: dataset.scope,
      })
      if (!result.ok) throw new Error(result.error.message)
      if (result.value.handoff?.kind === 'notice')
        proofs.push({ args, handoff: result.value.handoff })
    }
  }
  return { scenario, dataset, proofs }
}

let pending: Promise<Awaited<ReturnType<typeof findNoticeProofs>>> | undefined
export function noticeFixture() {
  return (pending ??= findNoticeProofs())
}
