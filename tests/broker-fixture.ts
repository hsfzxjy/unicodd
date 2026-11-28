import type {
  CanonicalRecoveryDataset,
  Handoff,
  RecoveryContext,
  RecoveryRequest,
} from '../src/lib/recovery'
import { engine, production } from './scenario-content'

export function scopeAppeals(
  dataset: CanonicalRecoveryDataset,
): Extract<Handoff, { kind: 'appeals' }> {
  return {
    version: 1,
    kind: 'appeals',
    incident: dataset.incident,
    revision: dataset.revision,
    records: dataset.appeals.filter(({ diagnostic }) => !diagnostic).map(({ id }) => id),
  }
}

export async function brokerFixture() {
  const entry = (await production.manifest()).find(({ id }) => id === '005-the-handshake')!
  const scenario = await production.scenario(entry)
  const dataset = scenario.recovery?.dataset
  const exercise = dataset?.kind === undefined ? dataset?.exercise : undefined
  if (!dataset || dataset.kind || exercise?.kind !== 'broker-claims')
    throw new Error('The broker test needs the active exercise.')
  const claims = exercise.observations.map(({ appeal, intakeKey, deskKey }) => {
    const registration = dataset.appeals.find(({ id }) => id === appeal)!.registration
    const original = dataset.receipts.find(
      (row) => row.registration === registration && !row.diagnostic,
    )!
    const { handle } = exercise.papers.find(
      ({ backing }) => backing.kind === 'consent' && backing.id === original.id,
    )!
    return {
      receipt: original.id,
      owner: original.owner,
      channel: original.channel,
      args: [appeal, handle, intakeKey, deskKey],
    }
  })
  return { scenario, dataset, prior: scopeAppeals(dataset), claims }
}

export async function brokerHandoffs() {
  const { scenario, dataset, prior, claims } = await brokerFixture()
  const entry = (await production.manifest()).find(({ id }) => id === scenario.recovery!.prior)!
  const backlog = await production.scenario(entry)
  async function run(request: Omit<RecoveryRequest, 'version'>) {
    const result = await engine.runRecovery({ version: 1, ...request })
    if (!result.ok || !result.value.solved)
      throw new Error('Could not earn ' + request.command + ' in the test fixture.')
    return result.value
  }
  const queue = backlog.recovery!.dataset
  const replay = await run({
    dataset: queue,
    command: 'replay',
    args: ['en-US', 'primary', 'composite', '2', 'start'],
  })
  const appeals = (
    await run({ dataset: queue, command: 'recover', args: prior.records, context: replay.context })
  ).handoff
  if (appeals?.kind !== 'appeals') throw new Error('Missing earned appeals.')

  let context: RecoveryContext | undefined
  for (const { args } of claims)
    context = (await run({ dataset, command: 'fetch-consent', args, context, prior: appeals }))
      .context
  const approvals = (
    await run({
      dataset,
      command: 'bind-consents',
      args: claims.map(({ receipt }) => receipt),
      context,
      prior: appeals,
    })
  ).handoff
  if (approvals?.kind !== 'approvals') throw new Error('Missing earned approvals.')
  return { [backlog.id]: appeals, [scenario.id]: approvals }
}
