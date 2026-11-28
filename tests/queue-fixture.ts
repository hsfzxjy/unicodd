import { engine, production } from './scenario-content'

export async function queueFixture() {
  const entry = (await production.manifest()).find(({ id }) => id === '004-the-backlog')!
  const scenario = await production.scenario(entry)
  const dataset = scenario.recovery?.dataset
  const exercise = dataset?.kind === undefined ? dataset?.exercise : undefined
  if (!dataset || dataset.kind || exercise?.kind !== 'queue-resume')
    throw new Error('Expected the printer resume exercise.')
  const anchor = dataset.appeals.find(
    ({ registration }) => registration === exercise.printerReceipt.intakeRegistration,
  )!
  const appeals = dataset.appeals.filter(({ diagnostic }) => !diagnostic)
  const other = appeals.find(({ id }) => id !== anchor.id)!
  return { scenario, dataset, exercise, anchor, other, appeals }
}

export async function earnQueueTraversal() {
  const { dataset, anchor } = await queueFixture()
  const result = await engine.runRecovery({
    version: 1,
    dataset,
    command: 'resume',
    args: [anchor.title, anchor.id],
  })
  if (!result.ok || !result.value.solved || !result.value.context.queueResume)
    throw new Error('Could not verify the printer continuation in the test fixture.')
  return result.value.context
}
