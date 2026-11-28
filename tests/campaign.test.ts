import { expect, it } from 'vitest'
import { campaignKey, createCampaign } from '../src/lib/campaign'
import { parseCommand } from '../src/lib/commands'
import { createRuntime } from '../src/lib/runtime'
import { engine, production } from './scenario-content'
import { noticeFixture } from './notice-fixture'

function storage() {
  const entries = new Map<string, string>()
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
    removeItem: (key: string) => entries.delete(key),
  }
}
const load = async () => production.campaign(await production.manifest())

it('keeps campaign progression and inbox separate from replayable sessions', async () => {
  const scenarios = await load()
  const [relay, dead, index, backlog] = scenarios
  const disk = storage()
  let campaign = createCampaign(scenarios, disk)
  let runtime = createRuntime(relay, engine, campaign)
  const run = (command: string) => runtime.dispatch(parseCommand(command)!)
  expect(campaign.destinations()).toEqual([relay])
  expect(campaign.progress).toEqual({ completed: 0, total: scenarios.length })
  expect(await run('scenario ' + dead.id)).toMatchObject({ output: [{ kind: 'error' }] })
  await run('connect relay-07')
  await run('login \u{1D40C}AINT')
  expect(campaign.completed(relay.id)).toBe(false)
  expect(campaign.progress.completed).toBe(0)
  await run('cat /queue/8c2f.msg')
  expect(campaign.destinations()).toEqual([relay, dead])
  expect(campaign.progress.completed).toBe(1)
  await run('local mail favor')
  await run('local mail missing-notice')
  expect(runtime.state.readMail).toEqual(['favor', 'missing-notice'])
  expect(runtime.state.readResources).toEqual(['001-the-relay/relay-07/incident'])
  await runtime.dispatch({ type: 'reset' })
  expect(runtime.state.completed).toBe(false)
  expect(runtime.state.readMail).toEqual([])
  expect(runtime.state.readResources).toEqual([])
  const restarted = createCampaign(scenarios, disk)
  expect(restarted.read).toEqual([])
  expect(restarted.readResources).toEqual([])
  expect(campaign.completed(relay.id)).toBe(true)
  await run('connect relay-07')
  await run('login \u{1D40C}AINT')
  expect((await run('cat /queue/8c2f.msg')).output?.map(({ kind }) => kind)).toEqual([
    'file',
    'objective',
  ])
  campaign = createCampaign(scenarios, disk)
  expect(campaign.progress.completed).toBe(1)
  expect(campaign.read).toEqual([])
  expect(campaign.readResources).toEqual(['001-the-relay/relay-07/incident'])
  expect(campaign.delivered).toEqual(['favor', 'missing-notice'])
  expect(campaign.current).toBe(relay.id)
  expect(
    await createRuntime(relay, engine, campaign).dispatch({ type: 'scenario', id: dead.id }),
  ).toEqual({ enter: dead.id })
  campaign.enter(dead.id)
  campaign = createCampaign(scenarios, disk)
  expect(campaign.current).toBe(dead.id)
  runtime = createRuntime(dead, engine, campaign)
  expect(runtime.state.identity.role).toBe('incident-reviewer')
  expect(await run('cat /spool/2917.msg')).toMatchObject({ output: [{ kind: 'file' }] })
  expect(await run('cat /delivered/2917.msg')).toMatchObject({ output: [{ kind: 'error' }] })
  expect(await run('route-trial')).toEqual({ compose: 'route-trial' })
  expect(await run('route-trial header strip,hold,lookup all')).toMatchObject({
    output: [
      {
        kind: 'report',
        rows: [
          expect.objectContaining({ label: 'H-11' }),
          expect.objectContaining({ label: 'H-12' }),
          expect.objectContaining({ label: 'H-13' }),
        ],
      },
    ],
  })
  expect(await run('restore-notice strip,hold,lookup size,guard,resolve')).toMatchObject({
    output: [
      expect.objectContaining({ kind: 'error', text: expect.stringContaining('diverge') }),
      expect.objectContaining({ kind: 'report' }),
    ],
  })
  const { proofs } = await noticeFixture()
  await run('restore-notice ' + proofs[0].args.join(' '))
  expect(runtime.state.flags).toContain('released')
  expect(runtime.state.completed).toBe(false)
  expect(campaign.progress.completed).toBe(1)
  await run('restore-notice ' + proofs[1].args.join(' '))
  await run('cat /delivered/2917.msg')
  expect(campaign.handoff(dead.id)).toEqual(proofs[0].handoff)
  expect(runtime.state.completed).toBe(true)
  await run('cat /delivered/2917.msg')
  expect(campaign.delivered).toEqual(['favor', 'missing-notice', 'missing-notice-reply'])
  campaign = createCampaign(scenarios, disk)
  expect(campaign.completed(dead.id)).toBe(true)
  expect(campaign.selectable(index.id)).toBe(true)
  expect(campaign.enter(index.id)).toBe(true)
  runtime = createRuntime(index, engine, campaign)
  expect(runtime.state.identity.role).toBe('auditor')
  expect(await run('cat /audit/identifier-review.txt')).toMatchObject({
    output: [{ kind: 'file', text: expect.stringContaining('Script profile: Mixed') }],
  })
  const exportPath = 'cat /exports/8c2f-originals.json'
  expect(await run(exportPath)).toMatchObject({ output: [{ kind: 'error' }] })
  expect(await run('reconcile')).toEqual({ compose: 'reconcile' })
  expect(await run('reconcile Mira')).toMatchObject({
    output: [{ text: expect.stringContaining('Protected canonical identifier') }],
  })
  expect(await run('reconcile Other')).toMatchObject({
    output: [{ text: expect.stringContaining('No matching collision record') }],
  })
  const candidate = '\u039cira'
  await run('reconcile ' + candidate)
  expect(runtime.state.flags).toEqual(['bucket_found'])
  expect(await run(exportPath)).toMatchObject({ output: [{ kind: 'error' }] })
  expect(await run('reconstruct Mira ' + candidate)).toMatchObject({
    output: [{ text: 'Registration B: spelling differs from the verified source.' }],
  })
  await run(String.raw`reconstruct Mira M\u000456ra`)
  expect(runtime.state.flags).toContain('export_ready')
  expect(runtime.state.completed).toBe(false)
  expect(campaign.finished).toBe(false)
  const output = (await run(exportPath)).output
  const file = output?.[0]
  if (file?.kind !== 'file') throw new Error('Expected the diagnostic export')
  const records = JSON.parse(file.text).records
  expect(records).toEqual([
    {
      id: '0001842',
      name: 'Mira',
      codepoints: ['U+004D', 'U+0069', 'U+0072', 'U+0061'],
      verified: true,
    },
    {
      id: '0002917',
      name: 'M\u0456ra',
      codepoints: ['U+004D', 'U+0456', 'U+0072', 'U+0061'],
      verified: true,
    },
  ])
  expect(campaign.finished).toBe(false)
  expect(campaign.selectable(backlog.id)).toBe(true)
  expect(await run(exportPath)).toMatchObject({ output: [{ kind: 'file' }] })
  await runtime.dispatch({ type: 'reset' })
  await run(String.raw`reconcile M\u000456ra`)
  await run(String.raw`reconstruct Mira M\u000456ra`)
  expect((await run(exportPath)).output?.map(({ kind }) => kind)).toEqual(['file', 'objective'])
  const restored = createCampaign(scenarios, disk)
  expect(restored.current).toBe(index.id)
  expect(restored.finished).toBe(false)
  expect(restored.progress).toEqual({ completed: 3, total: scenarios.length })
  expect(restored.delivered).toEqual([
    'favor',
    'missing-notice',
    'missing-notice-reply',
    'spoke-to-her',
    'we-have-the-records',
    'reopened-both-cases',
  ])
  expect(restored.reset()).toBe(relay.id)
  expect(restored.progress).toEqual({ completed: 0, total: scenarios.length })
  expect(restored.delivered).toEqual(['favor'])
  expect(restored.destinations()).toEqual([relay])
  expect(createCampaign(scenarios, disk).completed(relay.id)).toBe(false)
})

it('starts fresh when campaign storage is missing or malformed', async () => {
  const scenarios = await load()
  const [relay, dead] = scenarios
  const disk = storage()
  disk.setItem('unicodd.objective.' + relay.id, 'true')
  for (const malformed of ['', '{', '{"current":"wrong","levels":[]}']) {
    disk.setItem(campaignKey, malformed)
    const fresh = createCampaign(scenarios, disk)
    expect(fresh.current).toBe(relay.id)
    expect(fresh.selectable(dead.id)).toBe(false)
    expect(fresh.delivered).toEqual(['favor'])
  }
  expect(createCampaign(scenarios, undefined, dead.id).current).toBe(dead.id)
})

it('resets changed levels independently and keeps each update pending until entry', async () => {
  const scenarios = await load()
  const [relay, dead, index, backlog] = scenarios
  const disk = storage()
  let campaign = createCampaign(scenarios, disk)
  const { proofs } = await noticeFixture()
  for (const level of [relay, dead, index]) {
    expect(campaign.enter(level.id)).toBe(true)
    campaign.complete(level.id, level === dead ? proofs[0].handoff : undefined)
    campaign.markResourceRead(level.id + '/file')
    campaign.saveLevel(level.id, {
      runtime: createRuntime(level, engine, campaign).snapshot(),
      sessionExpanded: false,
    })
  }
  const indexWorkspace = campaign.level(index.id)
  const changed = [
    { ...relay, logicRevision: 2 },
    { ...dead, objective: { ...dead.objective, text: dead.objective.text + ' Updated.' } },
    index,
    { ...backlog, logicRevision: 2 },
    ...scenarios.slice(4),
  ]
  for (let reload = 0; reload < 2; reload++) {
    campaign = createCampaign(changed, disk)
    expect(campaign.updates).toEqual([relay.id, dead.id])
    expect(campaign.progress.completed).toBe(1)
    expect(campaign.current).toBe(index.id)
    expect(campaign.selectable(backlog.id)).toBe(true)
    expect(campaign.level(relay.id)).toBeUndefined()
    expect(campaign.level(dead.id)).toBeUndefined()
    expect(campaign.level(index.id)).toEqual(indexWorkspace)
    expect(campaign.readResources).toEqual([index.id + '/file'])
  }
  expect(campaign.enter(dead.id)).toBe(true)
  expect(createCampaign(changed, disk).updates).toEqual([relay.id])
  expect(campaign.enter(relay.id)).toBe(true)
  expect(createCampaign(changed, disk).updates).toEqual([])

  createCampaign(
    changed.filter(({ id }) => id !== index.id),
    disk,
  )
  campaign = createCampaign(changed, disk)
  expect(campaign.level(index.id)).toEqual(indexWorkspace)
  expect(campaign.completed(index.id)).toBe(true)
})

it('does not acknowledge the updated current level merely by reopening the game', async () => {
  const scenarios = await load()
  const [relay] = scenarios
  const disk = storage()
  createCampaign(scenarios, disk).complete(relay.id)
  const changed = [{ ...relay, logicRevision: 2 }, ...scenarios.slice(1)]
  for (let reload = 0; reload < 2; reload++) {
    const campaign = createCampaign(changed, disk)
    expect(campaign.current).toBe(relay.id)
    expect(campaign.updates).toEqual([relay.id])
    expect(campaign.completed(relay.id)).toBe(false)
  }
})
