import { expect, it, vi } from 'vitest'
import { createCampaign } from '../src/lib/campaign'
import { parseCommand, puzzleAction } from '../src/lib/commands'
import type { Handoff, RecoveryReport } from '../src/lib/recovery'
import { createRuntime } from '../src/lib/runtime'
import { replayJournal } from '../src/lib/workspace'
import type { Engine, Result } from '../src/types'
import { engine, production } from './scenario-content'

it('applies typed recovery transitions within the role and incoming handoff', async () => {
  const entry = (await production.manifest())[4]
  const scenario = await production.scenario(entry)
  const dataset = scenario.recovery!.dataset
  if (dataset.kind) throw new Error('Expected the canonical recovery dataset')
  dataset.exercise = { version: 1, kind: 'broker-claims' }
  const host = scenario.hosts[0]
  const [lookup, bind] = ['lookup', 'bind'].map((name) =>
    host.recovery!.find(({ command }) => command === name)!,
  )
  lookup.access = { roles: [host.guest.role] }
  lookup.invalidates = ['consent_verified']
  const { incident, revision } = dataset
  const handoff: Handoff = {
    version: 1,
    kind: 'approvals',
    incident,
    revision,
    approvals: [{ registration: 'sample', owner: 'test', receipt: 'example' }],
  }
  function withIncoming(records: string[]) {
    return createCampaign([scenario], undefined, undefined, {
      version: 1,
      current: scenario.id,
      discovered: [scenario.id],
      completed: [],
      delivered: [],
      read: [],
      priorHandoffs: {
        [scenario.id]: { version: 1, kind: 'appeals', incident, revision, records },
      },
    })
  }

  const rows = [{ label: 'Observation', fields: ['sample'] }]
  const report = (value: Partial<RecoveryReport>): Result<RecoveryReport> => ({
    ok: true,
    value: { solved: true, checks: [], declaredChecks: [], rows, context: {}, ...value },
  })
  const runRecovery = vi.fn<Engine['runRecovery']>()
  const evaluator = { ...engine, runRecovery }
  const campaign = withIncoming(['first', 'second'])
  const runtime = createRuntime(scenario, evaluator, campaign)
  const view = () => runtime.snapshot().recovery?.[host.id]
  const read = () => runtime.dispatch({ type: 'cat', path: '/outbox/authorization.txt' })
  expect((await read()).output?.[0].kind).toBe('error')
  expect(
    (await runtime.dispatch({ type: 'lookup', payloads: ['', 21 as never] })).output?.[0].kind,
  ).toBe('error')
  const otherRole = createRuntime(
    { ...scenario, hosts: [{ ...host, guest: { ...host.guest, role: 'observer' } }] },
    evaluator,
    campaign,
  )
  expect((await otherRole.dispatch(puzzleAction('lookup', ['tr', 'q']))).output?.[0].kind).toBe(
    'error',
  )
  expect(runRecovery).not.toHaveBeenCalled()

  runRecovery.mockResolvedValueOnce(
    report({ transition: 'replace-workspace', context: { marker: 'q\u0301' } }),
  )
  const raw = String.raw`lookup tr q\u000301`
  const typed = parseCommand(raw)!
  expect(typed).toEqual(puzzleAction('lookup', ['tr', 'q\u0301']))
  await runtime.dispatch(typed)
  expect(runRecovery.mock.calls[0][0]).toMatchObject({
    args: ['tr', 'q\u0301'],
    prior: { records: ['first', 'second'] },
  })
  expect(view()).toEqual({ context: { marker: 'q\u0301' }, handoff: undefined })

  runRecovery.mockResolvedValueOnce(
    report({ transition: 'replace-workspace', handoff, context: view()!.context }),
  )
  await runtime.dispatch(puzzleAction(bind.command, ['setting', 'one', 'two']))
  expect(runtime.state.flags).toContain('consent_verified')
  expect(view()?.handoff).toEqual(handoff)

  runRecovery.mockResolvedValueOnce(
    report({ transition: 'unchanged', handoff, context: { marker: 'ignored' } }),
  )
  await runtime.dispatch(typed)
  expect(view()).toEqual({ handoff, context: { marker: 'q\u0301' } })
  expect(runtime.state.flags).toContain('consent_verified')

  runRecovery.mockResolvedValueOnce({
    ok: false,
    error: { code: 'invalid_input', message: 'Invalid query' },
  })
  await runtime.dispatch(typed)
  expect(view()?.handoff).toEqual(handoff)
  expect(runtime.state.flags).toContain('consent_verified')

  runRecovery.mockResolvedValueOnce(
    report({
      transition: 'replace-and-invalidate',
      solved: false,
      handoff,
      context: { marker: 'partial' },
    }),
  )
  expect((await runtime.dispatch(typed)).output).toMatchObject([
    { kind: 'error' },
    { kind: 'report', rows },
  ])
  expect(view()).toEqual({ context: { marker: 'partial' }, handoff: undefined })
  expect((await read()).output?.[0].kind).toBe('error')

  const saved = JSON.parse(JSON.stringify(runtime.snapshot()))
  expect(createRuntime(scenario, evaluator, campaign, saved).snapshot()).toEqual(runtime.snapshot())
  const otherIncoming = createRuntime(
    scenario,
    evaluator,
    withIncoming(['first', 'different']),
    saved,
  )
  expect(otherIncoming.snapshot().recovery).toBeUndefined()
  expect(otherIncoming.state.flags).toEqual([])

  let finish!: (value: Result<RecoveryReport>) => void
  runRecovery.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve
    }),
  )
  const pending = runtime.dispatch(puzzleAction('lookup', ['tr', 'q\u0301']))
  expect((await runtime.dispatch(typed)).output?.[0].kind).toBe('error')
  await runtime.dispatch({ type: 'reset' })
  finish(report({ transition: 'replace-workspace', context: { marker: 'stale' } }))
  expect(await pending).toEqual({})
  expect(view()).toBeUndefined()
})

it('restores a current dossier draft and rechecks its proof before opening the report', async () => {
  const entry = (await production.manifest())[9]
  const scenario = await production.scenario(entry)
  const dataset = {
    version: 1,
    revision: 'workspace-test',
    query: 'île',
    approvedFields: ['text'],
    records: [{ id: 'one', eligible: true, fields: { text: '🧪 l’i\u0302le' } }],
  }
  const snapshot = await engine.validateDossier(dataset)
  if (!snapshot.ok) throw new Error(snapshot.error.message)
  scenario.dossier = { ...scenario.dossier!, dataset, snapshot: snapshot.value }
  const campaign = createCampaign([scenario], undefined, scenario.id)
  const evaluator: Engine = {
    ...engine,
    async runDossier(request) {
      const result = await engine.runDossier(request)
      if (result.ok)
        result.value.transition =
          request.command === 'tokens' ? 'unchanged' : 'replace-and-invalidate'
      return result
    },
  }
  const runtime = createRuntime(scenario, evaluator, campaign)
  const host = runtime.state.host!.id
  const read = { type: 'cat', path: '/reports/selection.txt' } as const
  const candidate = ['I\u0302LE', 'fr/nfd/fold', 'approved']
  await runtime.dispatch(puzzleAction('search', candidate))
  expect(runtime.state.flags).toEqual([])
  await runtime.dispatch(puzzleAction('select'))
  expect(runtime.state.flags).toContain('selection_verified')
  await runtime.dispatch(puzzleAction('tokens', ['one', 'text', 'fr/nfd/fold']))
  expect(runtime.state.flags).toContain('selection_verified')
  const saved = structuredClone(runtime.snapshot())

  const mismatched = structuredClone(saved)
  mismatched.dossier![host].candidate![0] = 'wrong'
  const unverified = createRuntime(scenario, evaluator, campaign, mismatched)
  await unverified.restoreWorkspace()
  expect(unverified.snapshot().dossier?.[host].candidate?.[0]).toBe('wrong')
  expect(unverified.snapshot().dossier?.[host].receipt).toBeUndefined()
  expect((await unverified.dispatch(read)).output?.[0].kind).toBe('error')

  const restored = createRuntime(scenario, evaluator, campaign, saved)
  expect((await restored.dispatch(read)).output?.[0].kind).toBe('error')
  await restored.restoreWorkspace()
  expect(restored.snapshot()).toEqual(saved)
  const journal = {
    start: { runtime: saved, campaign: campaign.snapshot() },
    welcome: false,
    commands: [{ id: 1, action: read }],
  }
  const replayed = await replayJournal(journal, scenario, [scenario], evaluator, scenario.id)
  expect(replayed.entries[0].output.map(({ kind }) => kind)).toContain('report')

  expect((await restored.dispatch(read)).output?.map(({ kind }) => kind)).toContain('report')
  await restored.dispatch(puzzleAction('search', ['wrong', 'fr/nfd/fold', 'approved']))
  expect(restored.snapshot().dossier?.[host].receipt).toBeUndefined()
  await restored.dispatch({ type: 'reset' })
  expect((await restored.dispatch(read)).output?.map(({ kind }) => kind)).toContain('report')
})
