import { readdir } from 'node:fs/promises'
import { expect, it, vi } from 'vitest'
import { createContentLoader } from '../src/lib/content'
import { levelRevision } from '../src/lib/scenario'
import { engine, fixtures, production, productionRoot, readProduction } from './scenario-content'

it('loads the production scenario catalog in progression order', async () => {
  const entries = await production.manifest()
  expect(entries.map(({ id }) => id)).toEqual([
    '001-the-relay',
    '002-dead-letter',
    '003-the-index',
    '004-the-backlog',
    '005-the-handshake',
    '006-the-release',
    '007-the-other-side',
    '008-the-fragments',
    '009-the-boundary',
    '010-the-needle',
    '011-the-mask',
    '012-the-parcel',
  ])
  const scenarios = await production.campaign(entries)
  expect(scenarios.map(({ objective }) => (objective.progress?.steps.length ?? 0) + 1)).toEqual([
    2, 2, 3, 3, 3, 3, 2, 2, 2, 3, 3, 3,
  ])
  expect(await readdir(productionRoot)).toEqual([
    'dossier',
    'manifest.json',
    'recovery',
    'scenarios',
  ])
  expect(await readdir(new URL('scenarios/', productionRoot))).toEqual(entries.map(({ id }) => id))
  const scenario = await production.scenario(entries[0])
  expect(scenario.inbox?.initial).toEqual(['favor'])
  expect(scenario.hosts[0].resources.filter(({ type }) => type === 'mail')).toHaveLength(3)
})

it('loads a different authored structure with an initial host and a flag-gated second host', async () => {
  const [entry] = await fixtures.manifest()
  const scenario = await fixtures.scenario(entry)
  expect(scenario.initialHost).toBe('shelf')
  expect(scenario.hosts[1].discover).toBe('index_seen')
  expect(scenario.objective.read).toBe('annex_file')
})

function override(file: string, body: unknown) {
  return createContentLoader(async (path) => {
    if (path !== file) return readProduction(path)
    if (body instanceof Error) throw body
    return body instanceof Uint8Array ? body : new TextEncoder().encode(JSON.stringify(body))
  }, engine)
}

it('rejects invalid manifest versions, duplicate IDs and unsafe references', async () => {
  const [entry] = await production.manifest()
  for (const [value, issue] of [
    [{ version: 2 }, /manifest\.json.*version.*Unsupported/],
    [{ version: 1, scenarios: [entry, entry] }, /scenarios\[1\]\.id.*Duplicate/],
    [
      { version: 1, scenarios: [{ ...entry, scenario: '../scenario.json' }] },
      /scenarios\[0\]\.scenario.*relative/,
    ],
  ] as const) {
    await expect(override('manifest.json', value).manifest()).rejects.toThrow(issue)
  }
})

it('reports invalid UTF-8, malformed JSON, and missing assets by path', async () => {
  const [entry] = await production.manifest()
  await expect(override(entry.scenario, new Uint8Array([255])).scenario(entry)).rejects.toThrow(
    /scenario\.json.*Invalid UTF-8/,
  )
  await expect(override(entry.scenario, new Uint8Array([123])).scenario(entry)).rejects.toThrow(
    /scenario\.json.*Invalid JSON/,
  )
  const asset = entry.scenario.replace('scenario.json', 'files/README.txt')
  await expect(override(asset, new Error('HTTP 404')).scenario(entry)).rejects.toThrow(
    /README\.txt.*404/,
  )
})

it.each([
  [
    'reversed output timing range',
    (body) => {
      body.outputTiming.cat[0].maxMs = 20
    },
    /outputTiming\.cat\[0\]\.maxMs.*integer from 70 to 2000/,
  ],
  [
    'duplicate output timing boundary',
    (body) => {
      body.outputTiming.cat[1].afterRows = 0
    },
    /outputTiming\.cat\[1\]\.afterRows.*Duplicate/,
  ],
  [
    'version',
    (body) => {
      body.version = 2
    },
    /scenario\.json.*version.*Unsupported/,
  ],
  [
    'role',
    (body) => {
      body.hosts[0].resources.find(
        (resource: { id: string }) => resource.id === 'incident',
      ).access.roles = ['visitor']
    },
    /resources\[\d+\].*Unknown role/,
  ],
  [
    'effect',
    (body) => {
      body.hosts[0].login.success[0] = { type: 'execute' }
    },
    /login\.success\[0\]\.type.*Unsupported effect/,
  ],
  [
    'duplicate milestone identity',
    (body) => {
      body.hosts[0].login.success.push(body.hosts[0].login.success[0])
    },
    /milestone\.id.*Duplicate/,
  ],
  [
    'unsupported milestone effect',
    (body) => {
      body.hosts[0].login.success[1].milestone = body.hosts[0].login.success[0].milestone
    },
    /milestone.*Unknown field/,
  ],
  [
    'status transition with no condition',
    (body) => {
      body.hosts[0].status[0].after = { value: 'Available' }
    },
    /status\[0\]\.after.*flag or a role/,
  ],
  [
    'invalid host status explanation',
    (body) => {
      body.hosts[0].status[0].description = 7
    },
    /status\[0\]\.description.*text/i,
  ],
  [
    'missing case step condition',
    (body) => {
      body.objective.progress.steps[0].status = 'Unlisted check'
    },
    /progress\.steps\[0\]\.status.*matching host status/,
  ],
  [
    'repeated case step condition',
    (body) => {
      body.objective.progress.steps.push(body.objective.progress.steps[0])
    },
    /progress\.steps\[1\]\.status.*Duplicate/,
  ],
  [
    'case step unsupported by its host',
    (body) => {
      const step = body.objective.progress.steps[0]
      delete step.status
      step.state = 'dossier-candidate'
    },
    /progress\.steps\[0\]\.state.*does not provide the corresponding operation/,
  ],
  [
    'unsupported record format',
    (body) => {
      body.hosts[0].resources[0].format = 'html'
    },
    /format.*Unknown file format/,
  ],
  [
    'objective',
    (body) => {
      body.objective.read = 'queue'
    },
    /objective\.read.*Unknown file resource/,
  ],
  [
    'hierarchy',
    (body) => {
      body.hosts[0].resources[0].path = '/missing/README'
    },
    /README requires a directory/,
  ],
  [
    'flag',
    (body) => {
      body.hosts[0].resources[0].discover = { flag: 'unknown' }
    },
    /Unknown flag/,
  ],
  [
    'binding',
    (body) => {
      body.hosts[0].login.input = 'missing'
    },
    /Unknown puzzle input/,
  ],
  [
    'feedback',
    (body) => {
      body.hosts[0].login.rejected[0].check = 'missing'
    },
    /Unknown puzzle check/,
  ],
  [
    'character lines',
    (body) => {
      body.hosts[0].resources.find(
        (resource: { id: string }) => resource.id === 'keypad',
      ).inspectLines = [99]
    },
    /inspectLines.*line number/,
  ],
  [
    'initial mail reference',
    (body) => {
      body.inbox.initial = ['unknown']
    },
    /inbox\.initial.*Unknown inbox message/,
  ],
  [
    'delivery reference',
    (body) => {
      body.hosts[0].login.success.push({ type: 'deliverMail', message: 'unknown' })
    },
    /login\.success.*Unknown inbox message/,
  ],
] as [string, (body: any) => void, RegExp][])(
  'rejects invalid %s',
  async (_name, mutate, issue) => {
    const [entry] = await production.manifest()
    const data = JSON.parse((await readProduction(entry.scenario)).toString())
    mutate(data)
    await expect(override(entry.scenario, data).scenario(entry)).rejects.toThrow(issue)
  },
)

it('validates archived mail asset references and message headers', async () => {
  const [entry] = await production.manifest()
  const file = entry.scenario.replace('scenario.json', 'mail/login-compatibility.json')
  const asset = JSON.parse((await readProduction(file)).toString())
  await expect(override(file, new Error('HTTP 404')).scenario(entry)).rejects.toThrow(
    /login-compatibility\.json.*404/,
  )
  for (const [messages, issue] of [
    [[{ ...asset.messages[0], from: 'First\nSecond' }], /messages\[0\]\.from.*single-line/],
    [[asset.messages[0], asset.messages[0]], /messages\[1\]\.id.*Duplicate/],
    [[{ ...asset.messages[0], body: '' }], /messages\[0\]\.body.*nonempty/],
  ] as const) {
    await expect(override(file, { messages }).scenario(entry)).rejects.toThrow(issue)
  }
})

it('uses WASM to reject incompatible programs and invalid authored drafts', async () => {
  const [entry] = await production.manifest()
  const path = entry.scenario.replace('scenario.json', 'puzzle.json')
  const puzzle = JSON.parse((await readProduction(path)).toString())
  await expect(override(path, { ...puzzle, version: 2 }).scenario(entry)).rejects.toThrow(
    /puzzle\.json.*invalid_program/,
  )
  const data = JSON.parse((await readProduction(entry.scenario)).toString())
  data.hosts[0].login.initial = 'é'.repeat(16385)
  await expect(override(entry.scenario, data).scenario(entry)).rejects.toThrow(
    /puzzle\.json.*resource_limit/,
  )
})

it('rejects unknown progression destinations and unreachable scenarios', async () => {
  const entries = await production.manifest()
  const relay = entries[0].scenario
  const data = JSON.parse((await readProduction(relay)).toString())
  data.objective.onComplete[1].scenario = 'missing-host'
  await expect(override(relay, data).campaign(entries)).rejects.toThrow(
    /Invalid discovery destination/,
  )
  data.objective.onComplete.pop()
  await expect(override(relay, data).campaign(entries)).rejects.toThrow(
    /protected Relay incident read/,
  )
  data.objective.onComplete.push({ type: 'discover', scenario: entries[0].id })
  await expect(override(relay, data).campaign(entries)).rejects.toThrow(
    /Invalid discovery destination/,
  )
})

it('rejects invalid scalar references, resource links, and operation names', async () => {
  const [, entry] = await production.manifest()
  const sample = entry.scenario.replace('scenario.json', 'files/retained-tests.txt')
  for (const invalid of ['U+D800', 'U+110000', 'U+NOTHEX']) {
    await expect(
      override(sample, new TextEncoder().encode(invalid)).scenario(entry),
    ).rejects.toThrow(/Invalid scalar notation/)
  }
  const data = JSON.parse((await readProduction(entry.scenario)).toString())
  data.hosts[0].recovery[1].success[3].resource = 'absent'
  await expect(override(entry.scenario, data).scenario(entry)).rejects.toThrow(
    /Unknown linked resource/,
  )
  data.hosts[0].recovery[1].command = 'transfer'
  await expect(override(entry.scenario, data).scenario(entry)).rejects.toThrow(
    /Unknown dataset command/,
  )
})

it('validates multi-field bindings and distinct commands', async () => {
  const [, , index] = await production.manifest()
  const audit = JSON.parse((await readProduction(index.scenario)).toString())
  const fields = audit.hosts[0].operations[1].fields
  const first = fields[1]
  const second = fields[3]
  const invalid = (issue: RegExp) =>
    expect(override(index.scenario, audit).scenario(index)).rejects.toThrow(issue)
  first.inspectors = ['utf-32']
  await invalid(/Unknown argument inspector/)
  first.inspectors = ['utf-8', 'utf-8']
  await invalid(/Duplicate value "utf-8"/)
  first.inspectors = ['utf-8', 'code-points']
  second.input = first.input
  await invalid(/Duplicate value "name_a"/)
  second.input = 'name_b'
  second.fixed = 'Mira'
  second.initial = 'Mira'
  await invalid(/Fixed fields cannot have a draft/)
  delete second.initial
  await invalid(/Fixed fields cannot have inspectors/)
  delete second.inspectors
  await invalid(/command argument count/)
  delete second.fixed
  audit.hosts[0].operations.push(audit.hosts[0].operations[0])
  await invalid(/Duplicate puzzle command/)
})

it('binds the archived router evidence, reviewer and body to the same scope', async () => {
  const [, dead] = await production.manifest()
  const read = async (path: string) => JSON.parse((await readProduction(path)).toString())
  const authored = await read(dead.scenario)
  const { dataset: path } = authored.recovery
  const dataset = await read(path)
  await expect(
    override(path, {
      ...dataset,
      samples: dataset.samples.slice(0, -1),
    }).scenario(dead),
  ).rejects.toThrow(/five unique notice sample IDs/)
  const samples = structuredClone(dataset.samples)
  samples[1].input = 'ops'
  await expect(override(path, { ...dataset, samples }).scenario(dead)).rejects.toThrow(
    /retained sample export differs/,
  )
  const body = dead.scenario.replace('scenario.json', 'mail/2917.json')
  const letter = await read(body)
  letter.messages[0].to = 'Registration 2917'
  await expect(override(body, letter).scenario(dead)).rejects.toThrow(/exact notice scope/)
  authored.objective.reopenFiled = false
  await expect(override(dead.scenario, authored).scenario(dead)).rejects.toThrow(
    /scoped notice read/,
  )
  authored.objective.reopenFiled = true
  authored.hosts[0].recovery[0].access.roles = ['guest']
  await expect(override(dead.scenario, authored).scenario(dead)).rejects.toThrow(
    /scoped reviewer role/,
  )
})

it('validates recovery datasets, authoring parameters and cross-scenario handoffs', async () => {
  const entries = await production.manifest()
  const [, , , backlog, handshake, release] = entries
  const datasetPath = 'recovery/8c2f.json'
  const read = async (path: string) => JSON.parse((await readProduction(path)).toString())
  const dataset = await read(datasetPath)
  const original = dataset.registrations[1].name
  dataset.registrations[1].name = 'Mira'
  await expect(override(datasetPath, dataset).scenario(backlog)).rejects.toThrow(
    /Recovery registrations differ from the verified original export/,
  )
  dataset.registrations[1].name = original
  dataset.receipts[1].owner = dataset.receipts[0].owner
  await expect(override(datasetPath, dataset).scenario(handshake)).rejects.toThrow(
    /one verified receipt from its owner/,
  )
  dataset.receipts[1].owner = dataset.registrations[1].owner
  dataset.cursors['deployed-v1'].record = 'absent'
  await expect(override(datasetPath, dataset).scenario(backlog)).rejects.toThrow(
    /Invalid queue cursor reference/,
  )
  delete dataset.cursors['deployed-v1'].record
  dataset.auditSamples[0].text = '\ud800'
  await expect(override(datasetPath, dataset).scenario(release)).rejects.toThrow(
    /Unpaired surrogate/,
  )

  const queue = await read(backlog.scenario)
  const [locale, strength] = queue.hosts[0].recovery[0].fields
  for (const [field, value, issue] of [
    [locale, 'invalid', /Choose en-US or sv-SE/],
    [strength, 'invalid', /Choose primary, secondary, or tertiary/],
  ] as const) {
    const initial = field.initial
    field.initial = value
    await expect(override(backlog.scenario, queue).scenario(backlog)).rejects.toThrow(issue)
    field.initial = initial
  }
  queue.hosts[0].recovery[2].rejected[0].check = 'typo'
  await expect(override(backlog.scenario, queue).scenario(backlog)).rejects.toThrow(
    /Unknown recovery check/,
  )

  const broker = await read(handshake.scenario)
  broker.recovery.prior = entries[2].id
  await expect(override(handshake.scenario, broker).campaign(entries)).rejects.toThrow(
    /Expected an earlier recovery scenario with the same dataset/,
  )
  const audit = await read(release.scenario)
  audit.objective.action = 'verify'
  await expect(override(release.scenario, audit).scenario(release)).rejects.toThrow(
    /Unknown recovery completion action/,
  )
})

it('loads case-local exercise references without mixing sibling datasets or revisions', async () => {
  const entries = await production.manifest()
  const [backlog, handshake] = entries.slice(3)
  const [current, other] = await Promise.all([
    production.scenario(backlog),
    production.scenario(handshake),
  ])
  const authored = JSON.parse((await readProduction(backlog.scenario)).toString())
  const path = backlog.scenario.replace('scenario.json', 'exercise.json')
  const exercise = JSON.parse((await readProduction(path)).toString())
  const ledgerPath = backlog.scenario.replace('scenario.json', 'files/deployment.log')
  const ledger = (await readProduction(ledgerPath)).toString()
  const encode = (value: unknown) => new TextEncoder().encode(JSON.stringify(value))
  const read = (file: string) =>
    file === path
      ? Promise.resolve(encode(exercise))
      : file === backlog.scenario
        ? Promise.resolve(encode(authored))
        : file === ledgerPath
          ? Promise.resolve(
              new TextEncoder().encode(
                ledger.replace('Printer Q-27', 'Printer ' + exercise.printerReceipt.printerBatch),
              ),
            )
          : readProduction(file)
  const validateRecovery = vi.fn(engine.validateRecovery)
  const runRecovery = vi.fn(engine.runRecovery)
  exercise.printerReceipt.printerBatch = 'Q-28'
  const loader = createContentLoader(read, { ...engine, validateRecovery, runRecovery })
  const [queue, broker] = await Promise.all([loader.scenario(backlog), loader.scenario(handshake)])
  expect(queue.recovery).toMatchObject({ exercisePath: path, dataset: { exercise } })
  expect(levelRevision(queue)).not.toEqual(levelRevision(current))
  expect(broker.recovery?.dataset).toHaveProperty('exercise.kind', 'broker-claims')
  expect(levelRevision(broker)).toEqual(levelRevision(other))
  expect(validateRecovery).toHaveBeenCalledWith(expect.objectContaining({ exercise }))
  expect(runRecovery).toHaveBeenCalledWith(
    expect.objectContaining({ dataset: queue.recovery?.dataset }),
  )

  exercise.titleCheckpoint.key[0]++
  await expect(createContentLoader(read, engine).scenario(backlog)).rejects.toThrow(
    /title checkpoint and printer intake/,
  )
  exercise.titleCheckpoint.key[0]--
  exercise.version = 2
  await expect(createContentLoader(read, engine).scenario(backlog)).rejects.toThrow(
    /exercise\.json.*version.*Unsupported/,
  )
  exercise.version = 1
  exercise.kind = 'unknown'
  await expect(createContentLoader(read, engine).scenario(backlog)).rejects.toThrow(
    /exercise\.json.*kind.*Unknown/,
  )
  authored.recovery.exercise = '../exercise.json'
  await expect(createContentLoader(read, engine).scenario(backlog)).rejects.toThrow(
    /recovery\.exercise.*relative/,
  )
})

it('requires the printer receipt and queue snapshot to match the playable evidence', async () => {
  const backlog = (await production.manifest())[3]
  const ledger = backlog.scenario.replace('scenario.json', 'files/deployment.log')
  const snapshot = backlog.scenario.replace('scenario.json', 'files/snapshot.txt')
  const body = (path: string) => readProduction(path).then((bytes) => bytes.toString())
  await expect(
    override(
      ledger,
      new TextEncoder().encode((await body(ledger)).replace('intake 0001842', 'intake 0002917')),
    ).scenario(backlog),
  ).rejects.toThrow(/deployment log differs/)
  await expect(
    override(
      snapshot,
      new TextEncoder().encode((await body(snapshot)).replace('Åtkomst', 'Atkomst')),
    ).scenario(backlog),
  ).rejects.toThrow(/queue snapshot or handoff differs/)
})

it('checks the Release spool evidence and approval guard against the audit fixture', async () => {
  const release = (await production.manifest())[5]
  const controls = release.scenario.replace('scenario.json', 'files/controls.txt')
  const body = (await readProduction(controls))
    .toString()
    .replace('Required reference: 12', 'Required reference: 1')
  await expect(
    override(controls, new TextEncoder().encode(body)).scenario(release),
  ).rejects.toThrow(/audit scope, print samples and rollback snapshot/)
  const authored = JSON.parse((await readProduction(release.scenario)).toString())
  delete authored.hosts[0].recovery[0].access.priorHandoff
  await expect(override(release.scenario, authored).scenario(release)).rejects.toThrow(
    /verified approvals/,
  )
})

it('passes the dossier exercise separately from the sealed catalog', async () => {
  const entry = (await production.manifest())[9]
  const original = await production.scenario(entry)
  const exercise = structuredClone(original.dossier?.exercise)
  if (exercise?.kind !== 'needle-rule') throw new Error('Expected authored word cards.')
  exercise.cards[0] = { id: 'QC-01', body: 's’été', segments: ['s’', 'été'] }
  const read = async (path: string) => {
    if (path === entry.scenario.replace('scenario.json', 'exercise.json'))
      return new TextEncoder().encode(JSON.stringify(exercise))
    if (path === entry.scenario.replace('scenario.json', 'files/word-checks.txt'))
      return new TextEncoder().encode(
        (await readProduction(path)).toString().replace('QC-01 · d’été · d’', 'QC-01 · s’été · s’'),
      )
    return readProduction(path)
  }
  const runDossier = vi.fn(engine.runDossier)
  const loader = createContentLoader(read, { ...engine, runDossier })
  const loaded = await loader.scenario(entry)
  expect(loaded.dossier?.snapshot).toBe(original.dossier?.snapshot)
  expect(levelRevision(loaded)).not.toBe(levelRevision(original))
  expect(runDossier).toHaveBeenCalledWith(
    expect.objectContaining({ exercise, dataset: original.dossier?.dataset }),
  )
})

it('rejects inconsistent broker records, clues and access rules during loading', async () => {
  const entry = (await production.manifest()).find(({ id }) => id === '005-the-handshake')!
  const exercisePath = entry.scenario.replace('scenario.json', 'exercise.json')
  const fixture = JSON.parse((await readProduction(exercisePath)).toString())
  fixture.papers[1].handle = fixture.papers[0].handle
  await expect(override(exercisePath, fixture).scenario(entry)).rejects.toThrow(
    /Invalid broker exercise quartet/,
  )

  const slips = entry.scenario.replace('scenario.json', 'files/channels.txt')
  const clues = (await readProduction(slips)).toString().replace(/^(AP-\d+\s+)\S+/mu, '$1other')
  await expect(override(slips, new TextEncoder().encode(clues)).scenario(entry)).rejects.toThrow(
    /channel slips differ/,
  )

  const authored = JSON.parse((await readProduction(entry.scenario)).toString())
  const lookup = authored.hosts[0].recovery.find(
    ({ command }: { command: string }) => command === 'lookup',
  )
  delete lookup.access.priorHandoff
  await expect(override(entry.scenario, authored).scenario(entry)).rejects.toThrow(
    /Broker commands require a role and the appeals handoff/,
  )
})

it('validates the gateway observations, unchanged resource and scoped report', async () => {
  const entry = (await production.manifest()).find(({ id }) => id === '007-the-other-side')!
  const exercisePath = entry.scenario.replace('scenario.json', 'exercise.json')
  const fixture = JSON.parse((await readProduction(exercisePath)).toString())
  fixture.history[2].rawPath = fixture.history[1].rawPath
  await expect(override(exercisePath, fixture).scenario(entry)).rejects.toThrow(
    /both failed observations/,
  )

  const logPath = entry.scenario.replace('scenario.json', 'files/gateway-log.txt')
  const log = (await readProduction(logPath))
    .toString()
    .replace('resource unchecked', 'resource miss')
  await expect(override(logPath, new TextEncoder().encode(log)).scenario(entry)).rejects.toThrow(
    /gateway log differs/,
  )

  const authored = JSON.parse((await readProduction(entry.scenario)).toString())
  const report = authored.hosts[0].resources.find(({ id }: { id: string }) => id === 'final-report')
  delete report.access.priorHandoff
  await expect(override(entry.scenario, authored).scenario(entry)).rejects.toThrow(
    /gateway report requires the scoped reviewer and a verified release/,
  )
})

it('validates sealed publication sources, the annotation sheet and selection access', async () => {
  const entry = (await production.manifest()).find(({ id }) => id === '011-the-mask')!
  const catalog = 'dossier/summer-duty.json'
  const dataset = JSON.parse((await readProduction(catalog)).toString())
  dataset.publication.documents[1].json += ' '
  await expect(override(catalog, dataset).scenario(entry)).rejects.toThrow(
    /differs from its sealed original JSON digest/,
  )
  const notes = entry.scenario.replace('scenario.json', 'files/annotation-notes.txt')
  const text = (await readProduction(notes)).toString().replace('[141,147)', '[142,147)')
  await expect(override(notes, new TextEncoder().encode(text)).scenario(entry)).rejects.toThrow(
    /annotation sheet differs/,
  )
  const scenario = JSON.parse((await readProduction(entry.scenario)).toString())
  delete scenario.hosts[0].recovery.find(({ command }: { command: string }) => command === 'patch')
    .access.priorHandoff
  await expect(override(entry.scenario, scenario).scenario(entry)).rejects.toThrow(
    /release reviewer and verified selection/,
  )
})

it('validates the starter placements, exact entry notes and verified publication gate', async () => {
  const entry = (await production.manifest()).find(({ id }) => id === '012-the-parcel')!
  const fixturePath = entry.scenario.replace('scenario.json', 'exercise.json')
  const transfer = JSON.parse((await readProduction(fixturePath)).toString())
  transfer.placements[6].path = 'different/Report.txt'
  await expect(override(fixturePath, transfer).scenario(entry)).rejects.toThrow(
    /starter transfer evidence must match/,
  )
  const opening = entry.scenario.replace('scenario.json', 'files/opening.txt')
  const notes = (await readProduction(opening)).toString().normalize('NFC')
  await expect(override(opening, new TextEncoder().encode(notes)).scenario(entry)).rejects.toThrow(
    /client contract.*must match/,
  )
  const scenario = JSON.parse((await readProduction(entry.scenario)).toString())
  delete scenario.hosts[0].recovery.find(({ command }: { command: string }) => command === 'assets')
    .access.priorHandoff
  await expect(override(entry.scenario, scenario).scenario(entry)).rejects.toThrow(
    /delivery operator and verified publication/,
  )
})

it('validates client word card coherence, their disclosed evidence, and catalog access', async () => {
  const entry = (await production.manifest()).find(({ id }) => id === '010-the-needle')!
  const exercise = entry.scenario.replace('scenario.json', 'exercise.json')
  const fixture = JSON.parse((await readProduction(exercise)).toString())
  fixture.cards[0].segments = ['d’été']
  await expect(override(exercise, fixture).scenario(entry)).rejects.toThrow(
    /Invalid client word cards/,
  )
  const cards = entry.scenario.replace('scenario.json', 'files/word-checks.txt')
  const clues = (await readProduction(cards)).toString().replace('d’ / été', 'd’été')
  await expect(override(cards, new TextEncoder().encode(clues)).scenario(entry)).rejects.toThrow(
    /word check evidence differs/,
  )
  const authored = JSON.parse((await readProduction(entry.scenario)).toString())
  const lookup = authored.hosts[0].recovery.find(
    ({ command }: { command: string }) => command === 'tokens',
  )
  delete lookup.access
  await expect(override(entry.scenario, authored).scenario(entry)).rejects.toThrow(
    /catalog reviewer role/,
  )
})

it('validates the retained bridge keys, original batch labels, and mutation scopes', async () => {
  const entry = (await production.manifest()).find(({ id }) => id === '009-the-boundary')!
  const exercisePath = entry.scenario.replace('scenario.json', 'exercise.json')
  const fixture = JSON.parse((await readProduction(exercisePath)).toString())
  fixture.records[2].legacyKey = 'ᲊora'
  await expect(override(exercisePath, fixture).scenario(entry)).rejects.toThrow(
    /Frozen references and interrupted keys/,
  )

  const batch = entry.scenario.replace('scenario.json', 'files/batch.txt')
  const normalized = (await readProduction(batch)).toString().replace('Cafe\u0301', 'Café')
  await expect(
    override(batch, new TextEncoder().encode(normalized)).scenario(entry),
  ).rejects.toThrow(/batch differs from the frozen references/)

  const authored = JSON.parse((await readProduction(entry.scenario)).toString())
  const put = authored.hosts[0].recovery.find(
    ({ command }: { command: string }) => command === 'index-put',
  )
  delete put.access.priorHandoff
  await expect(override(entry.scenario, authored).scenario(entry)).rejects.toThrow(
    /bridge reviewer needs verified ingestion/,
  )
})

it('requires the original capture seal, its ACK ledger and scoped receiver bindings', async () => {
  const entry = (await production.manifest()).find(({ id }) => id === '008-the-fragments')!
  const exercisePath = entry.scenario.replace('scenario.json', 'exercise.json')
  const fixture = JSON.parse((await readProduction(exercisePath)).toString())
  fixture.captureDigest = '0'.repeat(64)
  await expect(override(exercisePath, fixture).scenario(entry)).rejects.toThrow(
    /canonical capture digest/,
  )

  const ledger = entry.scenario.replace('scenario.json', 'files/ack-ledger.txt')
  const clues = (await readProduction(ledger)).toString().replace(/[a-f\d]{64}/u, '0'.repeat(64))
  await expect(override(ledger, new TextEncoder().encode(clues)).scenario(entry)).rejects.toThrow(
    /ACK ledger differs/,
  )

  const authored = JSON.parse((await readProduction(entry.scenario)).toString())
  const operation = authored.hosts[0].recovery.find(
    ({ command }: { command: string }) => command === 'ingest',
  )
  delete operation.access.priorHandoff
  await expect(override(entry.scenario, authored).scenario(entry)).rejects.toThrow(
    /Receiver commands require a role and the verified dispatch/,
  )
})
