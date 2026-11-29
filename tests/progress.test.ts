import { printRecipe, releaseCampaign } from './release-fixture'
import { expect, it } from 'vitest'
import { createCampaign } from '../src/lib/campaign'
import { parseCommand } from '../src/lib/commands'
import { createRuntime, type Action, type Output } from '../src/lib/runtime'
import { replayJournal } from '../src/lib/workspace'
import { engine, fixtures, production } from './scenario-content'
import { brokerFixture } from './broker-fixture'

const transitions = (output: Output[] = []) =>
  output.flatMap((row) => ('progress' in row && row.progress ? [row.progress] : []))

it('reconstructs milestone rows from a journal without duplicating campaign receipts', async () => {
  const [entry] = await fixtures.manifest()
  const scenario = await fixtures.scenario(entry)
  const shelf = scenario.hosts[0]
  const index = shelf.resources.find(({ id }) => id === 'index')
  const reveal = index?.type === 'file' && index.onRead[0]
  const elevate = shelf.operations[0].success[0]
  if (!reveal || reveal.type !== 'flag' || elevate.type !== 'session')
    throw new Error('Expected the fixture’s flag and role effects.')
  reveal.milestone = { id: 'annex', title: 'Annex listed', text: 'The annex is now visible.' }
  elevate.milestone = { id: 'curator', title: 'Curator access', text: 'The exhibit is readable.' }
  scenario.objective.completionBand = true

  const campaign = createCampaign([scenario])
  const runtime = createRuntime(scenario, engine, campaign)
  expect(runtime.caseProgress).toEqual({
    steps: [{ label: scenario.objective.text, complete: false }],
    completed: 0,
    nextIndex: 0,
  })
  const start = { runtime: runtime.snapshot(), campaign: campaign.snapshot() }
  const actions: Action[] = [
    { type: 'cat', path: '/index' },
    { type: 'cat', path: '/index' },
    { type: 'login', alias: '🧪' },
    { type: 'connect', host: 'annex', scope: 'local' },
    { type: 'cat', path: '/document' },
    { type: 'cat', path: '/document' },
  ]
  const live = []
  for (const action of actions) live.push(transitions((await runtime.dispatch(action)).output))
  expect(live.map((rows) => rows.map(({ scope }) => scope))).toEqual([
    ['subobjective'],
    [],
    ['subobjective'],
    [],
    ['scenario'],
    [],
  ])

  const replay = await replayJournal(
    { start, welcome: true, commands: actions.map((action, index) => ({ id: index + 1, action })) },
    scenario,
    [scenario],
    engine,
  )
  expect(replay.entries.slice(1).map(({ output }) => transitions(output))).toEqual(live)
  expect(replay.entries.every((record) => !record.freshProgress)).toBe(true)

  const restored = createCampaign([scenario], undefined, undefined, campaign.snapshot())
  const reopened = createRuntime(scenario, engine, restored, runtime.snapshot())
  await reopened.dispatch({ type: 'reset' })
  expect(restored.completed(scenario.id)).toBe(true)
  expect(reopened.state.completed).toBe(false)
  expect(reopened.caseProgress).toMatchObject({ completed: 1, nextIndex: -1 })
  for (const action of actions)
    expect(transitions((await reopened.dispatch(action)).output)).toEqual([])
  expect(restored.snapshot().milestones).toHaveLength(2)

  await reopened.dispatch({ type: 'resetCampaign' })
  expect(restored.snapshot().milestones).toBeUndefined()
  expect(transitions((await reopened.dispatch(actions[0])).output)).toEqual(live[0])
})

it('counts both authentic receipts once and leaves the authorization read as the last step', async () => {
  const scenarios = await production.campaign(await production.manifest())
  const { scenario, prior, dataset, claims } = await brokerFixture()
  const campaign = createCampaign(scenarios, undefined, scenario.id)
  campaign.complete(scenario.recovery!.prior!, prior)
  let runtime = createRuntime(scenario, engine, campaign)
  const run = (command: string) => runtime.dispatch(parseCommand(command)!)

  expect(runtime.caseProgress).toMatchObject({ completed: 0, nextIndex: 0 })
  await run('lookup intake ' + claims[0].channel)
  expect(runtime.caseProgress.steps[0].detail).toBe('0 of 2 receipts retrieved')
  await run('fetch-consent ' + claims[0].args.join(' '))
  await run('fetch-consent ' + claims[0].args.join(' '))
  const saved = structuredClone(runtime.snapshot())
  const diagnostic = dataset.receipts.find(({ diagnostic }) => diagnostic)!
  const receipts = saved.recovery?.['recovery-05'].context.receipts
  if (!Array.isArray(receipts)) throw new Error('Expected a staged receipt.')
  receipts.push(diagnostic.id, claims[1].receipt)
  runtime = createRuntime(scenario, engine, campaign, saved)
  await runtime.restoreWorkspace()
  expect(runtime.caseProgress.steps[0]).toMatchObject({
    complete: false,
    detail: '1 of 2 receipts retrieved',
  })

  await run('fetch-consent ' + claims[1].args.join(' '))
  expect(runtime.caseProgress).toMatchObject({ completed: 1, nextIndex: 1 })
  await run(
    'bind-consents ' +
      claims
        .map(({ receipt }) => receipt)
        .reverse()
        .join(' '),
  )
  expect(runtime.caseProgress).toMatchObject({ completed: 2, nextIndex: 2 })
  expect(campaign.progress.completed).toBe(1)
  await run('cat /outbox/authorization.txt')
  expect(campaign.progress.completed).toBe(2)
  await runtime.dispatch({ type: 'reset' })
  expect(runtime.caseProgress).toMatchObject({ completed: 3, nextIndex: -1 })
})

it('recalculates Release progress when a changed print recipe invalidates the dry run', async () => {
  const scenarios = await production.campaign(await production.manifest())
  const scenario = scenarios.find(({ id }) => id === '006-the-release')!
  const campaign = await releaseCampaign(scenarios)
  const runtime = createRuntime(scenario, engine, campaign)
  const run = (command: string) => runtime.dispatch(parseCommand(command)!)

  await run('preview ' + printRecipe.join(' '))
  await run('verify')
  expect(runtime.caseProgress).toMatchObject({ completed: 2, nextIndex: 2 })
  await run('preview ' + printRecipe.join(' '))
  expect(runtime.caseProgress).toMatchObject({ completed: 2, nextIndex: 2 })
  await run('preview CASE,STATE,LABEL egc:5 all uplus')
  expect(runtime.caseProgress).toMatchObject({ completed: 0, nextIndex: 0 })
  await run('commit')
  expect(runtime.caseProgress).toMatchObject({ completed: 0, nextIndex: 0 })
  expect(campaign.progress.completed).toBe(0)
})
