import type { Engine, EngineError, Program } from '../types.ts'
import { argumentInspectorIds } from './argument-inspectors.ts'
import { commandRegistry } from './commands.ts'
import {
  dossierArity,
  dossierCandidate,
  dossierExerciseKinds,
  dossierPredecessor,
  dossierStages,
  isDossierCommand,
  type DossierExercise,
  type DossierStage,
} from './dossier.ts'
import {
  handoffStages,
  deskArity,
  recoveryArity,
  recoveryExerciseKinds,
  type HandoffStage,
  type ExerciseFixture,
  type RecoveryCommand,
  type RecoveryDataset,
} from './recovery.ts'
import {
  parentPath,
  puzzleArity,
  type CaseStep,
  type Effect,
  type Guard,
  type Host,
  type Identity,
  type PuzzleBinding,
  type PuzzleCommand,
  type ProgressEffect,
  type MailMessage,
  type Resource,
  type RecoveryBinding,
  type Scenario,
} from './scenario.ts'
import { inspect, invalidNotation, unpairedSurrogate } from './unicode.ts'

export interface ScenarioEntry {
  id: string
  label: string
  scenario: string
  available: boolean
  initiallyDiscovered: boolean
}

const identifier = /^[a-zA-Z0-9_-]{1,64}$/
const assetPath = /^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/
const virtualPath = /^\/(?:[^/\\\u0000-\u001f\u007f]+\/)*[^/\\\u0000-\u001f\u007f]+$/u
const timedCommands = commandRegistry.map(({ name }) => name).filter((name) => name !== 'clear')
const datasetCommands = [
  ...(Object.keys(recoveryArity) as RecoveryCommand[]),
  ...Object.keys(dossierArity).filter(isDossierCommand),
]

function invalid(file: string, field: string, message: string): never {
  throw new Error(`${file}${field ? ` · ${field}` : ''} — ${message}`)
}

function inspectors(field: Field) {
  const seen = new Set<string>()
  return field.optional((list) =>
    list.list((item) => {
      const id = item.ref(argumentInspectorIds, 'argument inspector')
      item.unique(seen, id)
      return id
    }),
  )
}

class Field {
  readonly value: unknown
  readonly file: string
  readonly path: string

  constructor(value: unknown, file: string, path = '$') {
    this.value = value
    this.file = file
    this.path = path
  }

  fail(message: string): never {
    return invalid(this.file, this.path, message)
  }

  object(...keys: string[]) {
    if (typeof this.value !== 'object' || this.value === null || Array.isArray(this.value)) {
      return this.fail('Expected an object.')
    }
    const data = this.value as Record<string, unknown>
    for (const key of Object.keys(data)) {
      if (!keys.includes(key)) this.at(key, data[key]).fail('Unknown field.')
    }
    return (key: string) => this.at(key, Object.hasOwn(data, key) ? data[key] : undefined)
  }

  at(key: string, value: unknown) {
    return new Field(value, this.file, this.path === '$' ? key : `${this.path}.${key}`)
  }

  list<T>(read: (field: Field) => T): T[] {
    if (!Array.isArray(this.value)) return this.fail('Expected an array.')
    return this.value.map((item: unknown, index) =>
      read(new Field(item, this.file, `${this.path}[${index}]`)),
    )
  }

  optional<T>(read: (field: Field) => T): T | undefined {
    return this.value === undefined ? undefined : read(this)
  }

  text(allowEmpty = false): string {
    if (typeof this.value !== 'string' || (!allowEmpty && !this.value.trim()))
      return this.fail(allowEmpty ? 'Expected text.' : 'Expected nonempty text.')
    const offset = unpairedSurrogate(this.value)
    if (offset !== undefined) this.fail(`Unpaired surrogate at UTF-16 offset ${offset}.`)
    return this.value
  }

  id(): string {
    const id = this.text()
    return identifier.test(id) ? id : this.fail('Invalid ID.')
  }

  unique(seen: Set<string>, value = this.id()): string {
    if (seen.has(value)) this.fail(`Duplicate value "${value}".`)
    seen.add(value)
    return value
  }

  ref<T extends string>(values: readonly T[], kind: string): T {
    const value = this.text()
    return values.includes(value as T) ? (value as T) : this.fail(`Unknown ${kind} "${value}".`)
  }

  asset(json = false): string {
    const path = this.text()
    if (!assetPath.test(path) || (json && !path.endsWith('.json')))
      this.fail('Expected a relative asset path within the content directory.')
    return path
  }

  bool(): boolean {
    return typeof this.value === 'boolean' ? this.value : this.fail('Expected true or false.')
  }

  integer(min: number, max: number): number {
    const value = this.value
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max)
      return this.fail(`Expected an integer from ${min} to ${max}.`)
    return value
  }

  version() {
    if (this.value !== 1) this.fail('Unsupported schema version. Expected 1.')
  }
}

export function createContentLoader(
  read: (path: string) => Promise<ArrayBuffer | Uint8Array>,
  engine: Engine,
) {
  async function text(file: string): Promise<string> {
    let bytes: ArrayBuffer | Uint8Array
    try {
      bytes = await read(file)
    } catch (error) {
      invalid(file, '', error instanceof Error ? error.message : 'Could not read content.')
    }
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    } catch {
      return invalid(file, '', 'Invalid UTF-8.')
    }
  }

  async function json(file: string): Promise<Field> {
    const body = await text(file)
    try {
      return new Field(JSON.parse(body) as unknown, file)
    } catch {
      return invalid(file, '', 'Invalid JSON.')
    }
  }

  async function mailMessages(file: string): Promise<MailMessage[]> {
    const field = (await json(file)).object('messages')('messages')
    const seen = new Set<string>()
    let bodyLength = 0
    function header(field: Field) {
      const text = field.text()
      if (text.length > 200 || /[\u0000-\u001f\u007f]/u.test(text))
        field.fail('Expected a single-line mail header of at most 200 UTF-16 units.')
      return text
    }
    const messages = field.list((item) => {
      const get = item.object('id', 'from', 'to', 'subject', 'date', 'body')
      const id = get('id').unique(seen)
      const body = get('body').text()
      bodyLength += body.length
      if (bodyLength > 32_768) get('body').fail('Mail bodies exceed 32,768 UTF-16 units per asset.')
      return {
        id,
        from: header(get('from')),
        to: header(get('to')),
        subject: header(get('subject')),
        date: get('date').optional(header),
        body,
      }
    })
    if (!messages.length || messages.length > 32) field.fail('Expected 1 to 32 mail messages.')
    return messages
  }

  function engineFailure(file: string, error: EngineError): never {
    return invalid(file, error.path ?? '', `${error.code} · ${error.message}`)
  }

  const datasets = new Map<string, Promise<RecoveryDataset>>()
  const dossiers = new Map<string, Promise<{ dataset: unknown; snapshot: string }>>()

  async function loadDossier(path: string) {
    const { value: dataset } = await json(path)
    const validation = await engine.validateDossier(dataset)
    if (!validation.ok) engineFailure(path, validation.error)
    return { dataset, snapshot: validation.value }
  }

  async function loadExercise<Kind extends string>(
    path: string,
    kinds: readonly Kind[],
  ): Promise<ExerciseFixture<Kind>> {
    const field = await json(path)
    if (!field.value || typeof field.value !== 'object' || Array.isArray(field.value))
      return field.fail('Expected an exercise object.')
    const data = field.value as Record<string, unknown>
    field.at('version', data.version).version()
    const kind = field.at('kind', data.kind).ref(kinds, 'exercise kind')
    return { ...data, version: 1, kind }
  }

  async function loadDataset(
    path: string,
    archive?: string,
    exercisePath?: string,
  ): Promise<RecoveryDataset> {
    const data = await json(path)
    const kind = (data.value as { kind?: unknown } | null)?.kind
    const standalone = kind === 'notice-replay' || kind === 'desk-incident'
    if (standalone && (archive || exercisePath))
      data.fail('A standalone dataset cannot have an archive or exercise asset.')
    const value =
      archive || exercisePath
        ? {
            ...(data.value as object),
            ...(archive && { archive: (await json(archive)).value }),
            ...(exercisePath && {
              exercise: await loadExercise(exercisePath, recoveryExerciseKinds),
            }),
          }
        : data.value
    const validation = await engine.validateRecovery(value)
    if (!validation.ok) engineFailure(exercisePath ?? archive ?? path, validation.error)
    return value as RecoveryDataset
  }

  const loader = {
    async manifest(): Promise<ScenarioEntry[]> {
      const get = (await json('manifest.json')).object('version', 'scenarios')
      get('version').version()
      const seen = new Set<string>()
      return get('scenarios').list((field) => {
        const entry = field.object('id', 'label', 'scenario', 'available', 'initiallyDiscovered')
        return {
          id: entry('id').unique(seen),
          label: entry('label').text(),
          scenario: entry('scenario').asset(true),
          available: entry('available').optional((item) => item.bool()) ?? true,
          initiallyDiscovered: entry('initiallyDiscovered').optional((item) => item.bool()) ?? true,
        }
      })
    },

    async scenario(entry: ScenarioEntry): Promise<Scenario> {
      const file = entry.scenario
      const folder = file.slice(0, file.lastIndexOf('/') + 1)
      const root = await json(file)
      const get = root.object(
        'version',
        'logicRevision',
        'title',
        'introduction',
        'roles',
        'flags',
        'local',
        'initialHost',
        'hosts',
        'objective',
        'inbox',
        'recovery',
        'dossier',
        'outputTiming',
      )
      get('version').version()
      const outputTiming = get('outputTiming').optional((field): Scenario['outputTiming'] => {
        const commands = field.object(...timedCommands)
        return Object.fromEntries(
          timedCommands.flatMap((name) => {
            const seen = new Set<number>()
            const pauses = commands(name).optional((value) =>
              value
                .list((item) => {
                  const pause = item.object('afterRows', 'minMs', 'maxMs')
                  const boundary = pause('afterRows')
                  const afterRows = boundary.integer(0, Number.MAX_SAFE_INTEGER)
                  if (seen.has(afterRows)) boundary.fail('Duplicate output pause position.')
                  seen.add(afterRows)
                  const minMs = pause('minMs').integer(0, 2000)
                  const maxMs = pause('maxMs').integer(minMs, 2000)
                  return { afterRows, minMs, maxMs }
                })
                .sort((a, b) => a.afterRows - b.afterRows),
            )
            return pauses ? [[name, pauses]] : []
          }),
        )
      })
      const ids = (field: Field) => {
        const seen = new Set<string>()
        return field.list((item) => item.unique(seen))
      }
      const roles = ids(get('roles'))
      const flags = ids(get('flags'))
      const recovery = await get('recovery').optional(async (field) => {
        const data = field.object('dataset', 'source', 'prior', 'archive', 'exercise')
        const path = data('dataset').asset(true)
        const archive = data('archive').optional((item) => item.asset(true))
        const exercisePath = data('exercise').optional((item) => folder + item.asset(true))
        const key = JSON.stringify([path, archive, exercisePath])
        if (!datasets.has(key)) {
          datasets.set(
            key,
            loadDataset(path, archive, exercisePath).catch((error) => {
              datasets.delete(key)
              throw error
            }),
          )
        }
        const dataset = await datasets.get(key)!
        if (dataset.kind === 'notice-replay' || dataset.kind === 'desk-incident') {
          if (data('source').value !== undefined || data('prior').value !== undefined)
            field.fail('A standalone dataset cannot have an original export or predecessor.')
          return { path, dataset }
        }
        const source = data('source').asset(true)
        const originals = (await json(source)).object(
          'merge_event',
          'records',
          'canonical_identities',
          'merge_policy',
        )
        if (originals('merge_event').text() !== dataset.incident)
          data('source').fail('Original export and recovery incident differ.')
        const records = originals('records').list((item) => {
          const record = item.object('id', 'name', 'codepoints', 'verified')
          const name = record('name').text()
          if (
            record('codepoints')
              .list((point) => point.text())
              .join(' ') !==
            inspect(name)
              .map(({ notation }) => notation)
              .join(' ')
          )
            record('codepoints').fail('Code points differ from the exact original name.')
          return { id: record('id').id(), name, verified: record('verified').bool() }
        })
        if (
          records.length !== dataset.registrations.length ||
          !dataset.registrations.every(({ id, name, verified }) =>
            records.some(
              (record) => record.id === id && record.name === name && record.verified === verified,
            ),
          )
        )
          data('source').fail('Recovery registrations differ from the verified original export.')
        return {
          path,
          dataset,
          source,
          archive,
          exercisePath,
          prior: data('prior').optional((item) => item.id()),
        }
      })
      const inbox = await get('inbox').optional(async (field) => {
        const get = field.object('content', 'initial')
        const messages = await mailMessages(folder + get('content').asset(true))
        const messageIds = messages.map(({ id }) => id)
        const seen = new Set<string>()
        const initial = get('initial').list((item) =>
          item.unique(seen, item.ref(messageIds, 'inbox message')),
        )
        return { messages, initial }
      })
      const dossier = await get('dossier').optional(async (field) => {
        const get = field.object('dataset', 'prior', 'exercise')
        const path = get('dataset').asset(true)
        const exercisePath = get('exercise').optional((item) => folder + item.asset(true))
        if (!dossiers.has(path)) {
          dossiers.set(
            path,
            loadDossier(path).catch((error) => {
              dossiers.delete(path)
              throw error
            }),
          )
        }
        return {
          path,
          ...(await dossiers.get(path)!),
          prior: get('prior').optional((item) => item.id()),
          exercisePath,
          exercise: exercisePath
            ? ((await loadExercise(
                exercisePath,
                Object.values(dossierExerciseKinds),
              )) as DossierExercise)
            : undefined,
        }
      })
      const inboxIds = inbox?.messages.map(({ id }) => id) ?? []
      const needleExercise =
        dossier?.exercise?.kind === 'needle-rule' ? dossier.exercise : undefined
      const maskExercise = dossier?.exercise?.kind === 'mask-patches' ? dossier.exercise : undefined
      const parcelExercise =
        dossier?.exercise?.kind === 'parcel-layout' ? dossier.exercise : undefined
      const deliveryOperator = (access?: Guard) =>
        access?.roles?.length === 1 && access.roles[0] === 'delivery-operator'
      const releaseReviewer = (access?: Guard) =>
        access?.roles?.length === 1 &&
        access.roles[0] === 'release-reviewer' &&
        access.priorHandoff === 'selection'
      const catalogRole = (access?: Guard) =>
        access?.roles?.length === 1 &&
        access.roles[0] === 'catalog-reviewer' &&
        !access.priorHandoff
      const milestoneIds: Field[] = []
      const canonical = recovery?.dataset.kind === undefined ? recovery?.dataset : undefined
      const notice = recovery?.dataset.kind === 'notice-replay' ? recovery.dataset : undefined
      const desk = recovery?.dataset.kind === 'desk-incident'
      const reviewRole = (access?: Guard) =>
        access?.roles?.length === 1 &&
        access.roles[0] === 'incident-reviewer' &&
        !access.priorHandoff
      const brokerExercise =
        canonical?.exercise?.kind === 'broker-claims' ? canonical.exercise : undefined
      const queueExercise =
        canonical?.exercise?.kind === 'queue-resume' ? canonical.exercise : undefined
      const supportRole = (access?: Guard) =>
        access?.roles?.length === 1 && access.roles[0] === 'support-auditor' && !access.priorHandoff
      const frameExercise =
        canonical?.exercise?.kind === 'frame-recovery' ? canonical.exercise : undefined
      const auditLayout =
        canonical?.exercise?.kind === 'audit-layout' ? canonical.exercise : undefined
      const deliveryExercise =
        canonical?.exercise?.kind === 'delivery-ledger' ? canonical.exercise : undefined
      const indexExercise =
        canonical?.exercise?.kind === 'index-migration' ? canonical.exercise : undefined
      const gatewayRole = (access?: Guard) =>
        access?.roles?.length === 1 && access.roles[0] === 'gateway-reviewer'
      const bridgeRole = (access?: Guard) =>
        access?.roles?.length === 1 && access.roles[0] === 'bridge-reviewer'

      function identity(field: Field): Identity {
        const get = field.object('user', 'role')
        return { user: get('user').text(), role: get('role').ref(roles, 'role') }
      }

      function guard(field: Field): Guard {
        const get = field.object('roles', 'flag', 'priorHandoff')
        const priorHandoff = get('priorHandoff').optional((item) => {
          const predecessor = item.ref(
            [
              'appeals',
              'approvals',
              'release',
              'dispatch',
              'ingestion',
              'selection',
              'publication',
            ] as const,
            'prior handoff',
          )
          if (
            predecessor === 'selection'
              ? !maskExercise || !dossier?.prior
              : predecessor === 'publication'
                ? !parcelExercise || !dossier?.prior
                : !recovery?.prior ||
                  !{
                    appeals: brokerExercise,
                    approvals: auditLayout,
                    release: deliveryExercise,
                    dispatch: frameExercise,
                    ingestion: indexExercise,
                  }[predecessor]
          )
            item.fail('The prior handoff must match the case exercise and its predecessor.')
          return predecessor
        })
        return {
          roles: get('roles').optional((item) => item.list((role) => role.ref(roles, 'role'))),
          flag: get('flag').optional((item) => item.ref(flags, 'flag')),
          priorHandoff,
        }
      }

      function milestone(field: Field) {
        return field.optional((item) => {
          const get = item.object('id', 'title', 'text')
          const id = get('id')
          milestoneIds.push(id)
          return { id: id.id(), title: get('title').text(), text: get('text').text() }
        })
      }

      function effects(field: Field): Effect[] {
        return field.list((item) => {
          const type = item.object(
            'type',
            'identity',
            'flag',
            'text',
            'message',
            'resource',
            'milestone',
            'command',
          )('type').value
          switch (type) {
            case 'session': {
              const get = item.object('type', 'identity', 'milestone')
              return {
                type,
                identity: identity(get('identity')),
                milestone: milestone(get('milestone')),
              }
            }
            case 'flag': {
              const get = item.object('type', 'flag', 'milestone')
              return {
                type,
                flag: get('flag').ref(flags, 'flag'),
                milestone: milestone(get('milestone')),
              }
            }
            case 'clearFlag':
              return { type, flag: item.object('type', 'flag')('flag').ref(flags, 'flag') }
            case 'message':
              return { type, text: item.object('type', 'text')('text').text() }
            case 'resourceLink':
              return { type, resource: item.object('type', 'resource')('resource').id() }
            case 'operationLink': {
              const command = item
                .object(
                  'type',
                  'command',
                )('command')
                .ref(datasetCommands, 'dataset command')
              return { type, command }
            }
            case 'deliverMail':
              return {
                type,
                message: item.object('type', 'message')('message').ref(inboxIds, 'inbox message'),
              }
            default:
              return item.at('type', type).fail('Unsupported effect.')
          }
        })
      }

      async function recoveryBinding(field: Field): Promise<RecoveryBinding> {
        const get = field.object(
          'command',
          'actionLabel',
          'submitLabel',
          'label',
          'fields',
          'access',
          'success',
          'failure',
          'rejected',
          'quick',
          'invalidates',
        )
        const command = get('command').ref(datasetCommands, 'dataset command')
        const access = get('access').optional(guard)
        const deskCommand = Object.hasOwn(deskArity, command)
        if (deskCommand !== desk)
          get('command').fail('Desk commands require a standalone desk incident.')
        if (deskCommand && (access?.roles?.length !== 1 || access.priorHandoff))
          get('access').fail('Desk commands require a scoped role.')
        if (
          (maskExercise || command === 'patch') &&
          (!maskExercise ||
            !['source', 'map-span', 'json-check', 'patch', 'surfaces', 'audit'].includes(command) ||
            !releaseReviewer(access) ||
            access?.flag)
        )
          get('access').fail(
            'Publication review commands require the release reviewer and verified selection.',
          )
        if (
          needleExercise &&
          (!['search', 'tokens', 'select'].includes(command) ||
            !catalogRole(access) ||
            access?.flag)
        )
          get('access').fail('The client rule commands require the catalog reviewer role.')
        if (
          (parcelExercise || command === 'place' || command === 'layout') &&
          (!parcelExercise ||
            !['targets', 'probe-path', 'assets', 'layout', 'place', 'roundtrip'].includes(
              command,
            ) ||
            !deliveryOperator(access) ||
            access?.flag ||
            access?.priorHandoff !==
              (command === 'targets' || command === 'probe-path' ? undefined : 'publication'))
        )
          get('access').fail(
            'Parcel assembly requires the delivery operator and verified publication.',
          )
        const indexEdit = command === 'index-put' || command === 'index-verify'
        if (
          (indexExercise || indexEdit || command === 'index-view') &&
          (!indexExercise ||
            (!indexEdit && command !== 'index-view' && command !== 'identifier') ||
            !bridgeRole(access) ||
            access?.flag ||
            access?.priorHandoff !== (indexEdit ? 'ingestion' : undefined))
        )
          get('access').fail(
            'The bridge reviewer needs verified ingestion to edit or verify the index.',
          )
        if (
          deliveryExercise &&
          (!['deliveries', 'resolve', 'retry-delivery'].includes(command) ||
            !gatewayRole(access) ||
            access?.flag ||
            access?.priorHandoff !== (command === 'retry-delivery' ? 'release' : undefined))
        )
          get('access').fail(
            'The gateway reviewer needs the committed release to retry a delivery.',
          )
        if (
          auditLayout &&
          (!['preview', 'verify', 'commit'].includes(command) ||
            access?.roles?.length !== 1 ||
            access.roles[0] !== 'recovery-operator' ||
            access.priorHandoff !== 'approvals' ||
            access.flag)
        )
          get('access').fail(
            'Release commands require a recovery operator and the verified approvals.',
          )
        const queueCommand = command === 'queue-view' || command === 'resume'
        if (queueExercise && !queueCommand && command !== 'collate' && command !== 'recover')
          get('command').fail('Only queue continuation commands use the printer fixture.')
        if (
          (queueCommand || queueExercise) &&
          (!queueExercise || !supportRole(access) || access?.flag)
        )
          get('access').fail('Queue continuation commands require the support-auditor role.')
        const noticeCommand = command === 'route-trial' || command === 'restore-notice'
        if (notice && !noticeCommand)
          get('command').fail('Only router replay commands use the notice fixture.')
        if (noticeCommand && (!notice || !reviewRole(access) || access?.flag))
          get('access').fail('Router replay commands require the scoped reviewer role.')
        if (command === 'lookup' || command === 'fetch-consent' || command === 'bind-consents') {
          if (!brokerExercise || !access?.roles?.length || access.priorHandoff !== 'appeals')
            get('access').fail('Broker commands require a role and the appeals handoff.')
        }
        if (brokerExercise && command === 'casing' && !access?.roles?.length)
          get('access').fail('Broker casing requires a role.')
        if (
          command === 'capture' ||
          command === 'frame-check' ||
          command === 'quarantine' ||
          command === 'ingest'
        ) {
          if (!frameExercise || !access?.roles?.length || access.priorHandoff !== 'dispatch')
            get('access').fail('Receiver commands require a role and the verified dispatch.')
        }
        const seen = new Set<string>()
        const fields = get('fields').list((item) => {
          const field = item.object('input', 'label', 'initial', 'kind', 'inspectors')
          return {
            input: field('input').unique(seen),
            label: field('label').text(),
            initial: field('initial').text(true),
            inspectors: inspectors(field('inspectors')),
            kind:
              field('kind').optional((kind) =>
                kind.ref(['text', 'payload', 'json'] as const, 'argument kind'),
              ) ?? 'text',
          }
        })
        const args = fields.map(({ initial }) => initial)
        const arity = isDossierCommand(command) ? dossierArity[command] : recoveryArity[command]
        if (fields.length !== arity) get('fields').fail('Match the command argument count.')
        if (
          command === 'patch' &&
          fields.some(({ initial, kind }) => initial !== '' || kind !== 'text')
        )
          get('fields').fail('Both patch arguments start blank.')
        if (
          command === 'place' &&
          (fields.some(({ initial }) => initial !== '') ||
            fields[0].kind !== 'text' ||
            fields[1].kind !== 'payload')
        )
          get('fields').fail('Enter the item and the exact path in two blank fields.')
        if (parcelExercise && command === 'assets' && args[0] !== 'all')
          get('fields').fail('Start with the complete approved inventory.')
        if (command === 'index-view' && args[0] !== 'modern')
          get('fields').fail('Default to the modern candidate reader.')
        if (
          command === 'index-put' &&
          (args.some(Boolean) ||
            fields[0].kind !== 'text' ||
            fields[1].kind !== 'payload' ||
            !fields[1].inspectors?.includes('code-points') ||
            !fields[1].inspectors.includes('utf-8'))
        )
          get('fields').fail(
            'Use a blank stable record ID and blank posting key with both inspectors.',
          )
        if (
          command === 'retry-delivery' &&
          (!deliveryExercise ||
            args.some(Boolean) ||
            fields[0].kind !== 'text' ||
            fields
              .slice(1)
              .some(
                ({ kind, inspectors }) =>
                  kind !== 'payload' ||
                  !inspectors?.includes('code-points') ||
                  !inspectors.includes('utf-8'),
              ))
        )
          get('fields').fail(
            'Use a blank receipt ID and blank authority and path payloads with both inspectors.',
          )
        if (
          auditLayout &&
          command === 'preview' &&
          (args.join('/') !== '//all/uplus' || fields.some(({ kind }) => kind !== 'text'))
        )
          get('fields').fail(
            'Use blank layout and cut text, with all and uplus as the initial options.',
          )
        if (
          command === 'resume' &&
          (args.some(Boolean) ||
            fields[0].kind !== 'payload' ||
            fields[1].kind !== 'text' ||
            !fields[0].inspectors?.includes('code-points') ||
            !fields[0].inspectors?.includes('utf-8'))
        )
          get('fields').fail(
            'Resume requires a blank title witness with both inspectors and a blank appeal ID.',
          )
        if (
          noticeCommand &&
          (fields.some(({ kind }) => kind !== 'text') ||
            (command === 'route-trial' ? args.join('/') !== 'header//all' : args.join('/') !== '/'))
        )
          get('fields').fail('Use text fields with blank orders and the documented trial defaults.')
        const validationArgs =
          command === 'file-scope'
            ? [args[0] || 'exact']
            : command === 'move-claim'
              ? [args[0], args[1] || 'shared']
              : command === 'route-trial'
                ? ['header', 'lookup,hold,strip', 'all']
                : command === 'restore-notice'
                  ? ['lookup,hold,strip', 'resolve,guard,size']
                  : auditLayout && command === 'preview'
                    ? ['CASE,STATE,LABEL', 'egc:5', 'all', 'uplus']
                    : command === 'resume'
                      ? ['Printer test', 'AP-TEST']
                      : args
        const baseline = isDossierCommand(command)
          ? await engine.runDossier({
              version: 1,
              dataset: dossier?.dataset ?? field.fail('Declare a dossier snapshot.'),
              exercise: dossier?.exercise,
              command,
              args,
            })
          : await engine.runRecovery({
              version: 1,
              dataset: recovery?.dataset ?? field.fail('Declare a recovery dataset.'),
              command,
              args: validationArgs,
              direct: true,
            })
        if (!baseline.ok) engineFailure(file, baseline.error)
        const checks = baseline.value.declaredChecks
        const success = effects(get('success'))
        const invalidates =
          get('invalidates').optional((item) => item.list((flag) => flag.ref(flags, 'flag'))) ?? []
        if (deskCommand && (invalidates.length || (command !== 'file-scope' && success.length)))
          field.fail('Only filing the scope can apply desk effects.')
        if (command === 'route-trial' && (success.length || invalidates.length))
          field.fail('Router trials cannot change the review workspace.')
        if (command === 'queue-view' && (success.length || invalidates.length))
          field.fail('The queue view cannot change the printer workspace.')
        if (indexExercise && command !== 'index-verify' && success.length)
          field.fail('Only index verification can grant archive report access.')
        if (indexExercise && command !== 'index-put' && invalidates.length)
          field.fail('Only a changed posting can revoke unfiled archive proof.')
        if (
          deliveryExercise &&
          (command === 'deliveries' || command === 'resolve') &&
          (success.length || invalidates.length)
        )
          field.fail('Gateway ledger and resolver views are read-only.')
        return {
          command,
          label: get('label').text(),
          actionLabel: get('actionLabel').text(),
          submitLabel: get('submitLabel').text(),
          fields,
          access,
          success,
          failure: get('failure').text(),
          quick: get('quick').optional((item) => item.bool()) ?? false,
          invalidates,
          rejected:
            get('rejected').optional((item) =>
              item.list((field) => {
                const row = field.object('check', 'message', 'stage')
                return {
                  check: row('check').ref(checks, 'recovery check'),
                  message: row('message').text(),
                  stage: row('stage').optional((item) => item.id()),
                }
              }),
            ) ?? [],
        }
      }

      const programs = new Map<string, Promise<Program>>()
      async function loadProgram(path: string): Promise<Program> {
        const { value } = await json(path)
        const validation = await engine.validate(value)
        if (!validation.ok) engineFailure(path, validation.error)
        return value as Program
      }

      async function binding(field: Field, legacy: boolean): Promise<PuzzleBinding> {
        const get = field.object(
          'label',
          'puzzle',
          'input',
          'initial',
          'inspectors',
          'access',
          'success',
          'failure',
          'rejected',
          ...(legacy ? [] : ['command', 'actionLabel', 'submitLabel', 'fields']),
        )
        const command: PuzzleCommand = legacy
          ? 'login'
          : get('command').ref(Object.keys(puzzleArity) as PuzzleCommand[], 'puzzle command')
        const label = get('label').text()
        const initial = get('initial').optional((item) => item.text(true)) ?? ''
        const path = folder + get('puzzle').asset(true)
        if (!programs.has(path)) programs.set(path, loadProgram(path))
        const program = await programs.get(path)!
        const seen = new Set<string>()
        const fields = get('fields').optional((list) =>
          list.list((field) => {
            const get = field.object('input', 'label', 'initial', 'fixed', 'inspectors')
            const input = get('input').unique(
              seen,
              get('input').ref(program.inputs, 'puzzle input'),
            )
            const fixed = get('fixed').optional((item) => item.text())
            if (fixed !== undefined && get('initial').value !== undefined)
              get('initial').fail('Fixed fields cannot have a draft.')
            if (fixed !== undefined && get('inspectors').value !== undefined)
              get('inspectors').fail('Fixed fields cannot have inspectors.')
            return {
              input,
              label: get('label').text(),
              fixed,
              initial: get('initial').optional((item) => item.text(true)) ?? '',
              inspectors: inspectors(get('inspectors')),
            }
          }),
        )
        if (
          fields &&
          ['input', 'initial', 'inspectors'].some((key) => get(key).value !== undefined)
        )
          field.fail('Use fields or the single-input shorthand.')
        const bound = fields ?? [
          {
            input: get('input').ref(program.inputs, 'puzzle input'),
            label,
            initial,
            fixed: undefined,
            inspectors: inspectors(get('inspectors')),
          },
        ]
        if (
          bound.length !== program.inputs.length ||
          bound.filter((field) => field.fixed === undefined).length !== puzzleArity[command]
        )
          field.fail('Bind every puzzle input and match the command argument count.')
        const baseline = await engine.evaluate(
          program,
          Object.fromEntries(bound.map((field) => [field.input, field.fixed ?? field.initial])),
        )
        if (!baseline.ok) engineFailure(path, baseline.error)
        return {
          command,
          actionLabel: legacy ? 'Login' : get('actionLabel').text(),
          submitLabel: legacy ? 'Submit login' : get('submitLabel').text(),
          label,
          fields: bound,
          program,
          access: get('access').optional(guard),
          success: effects(get('success')),
          failure: get('failure').text(),
          rejected:
            get('rejected').optional((field) =>
              field.list((item) => {
                const get = item.object('check', 'message', 'stage')
                return {
                  check: get('check').ref(
                    program.checks.map(({ id }) => id),
                    'puzzle check',
                  ),
                  message: get('message').text(),
                  stage: get('stage').optional((item) => item.id()),
                }
              }),
            ) ?? [],
        }
      }

      const hostIds = new Set<string>()
      const resourceIds = new Set<string>()
      const fileIds: string[] = []

      async function host(field: Field): Promise<Host> {
        const get = field.object(
          'id',
          'name',
          'actionLabel',
          'guest',
          'welcome',
          'discover',
          'resources',
          'login',
          'operation',
          'operations',
          'recovery',
          'status',
        )
        if (
          ['login', 'operation', 'operations'].filter((key) => get(key).value !== undefined)
            .length > 1
        )
          field.fail('Use one binding declaration format per host.')
        const id = get('id').unique(hostIds)
        const paths = new Map<string, string>()
        const resources = await Promise.all(
          get('resources').list(async (field): Promise<Resource> => {
            const resource = field.object(
              'id',
              'path',
              'type',
              'content',
              'access',
              'discover',
              'denied',
              'inspectLines',
              'inspectNotation',
              'format',
              'onRead',
            )
            const id = resource('id').unique(resourceIds)
            const location = resource('path')
            const path = location.text()
            if (
              !virtualPath.test(path) ||
              path.split('/').some((part) => part === '.' || part === '..')
            )
              location.fail('Expected a canonical absolute resource path.')
            if (paths.has(path)) location.fail(`Duplicate path "${path}".`)
            const type = resource('type').ref(['directory', 'file', 'mail'], 'resource type')
            paths.set(path, type)
            const base = {
              id,
              path,
              access: resource('access').optional(guard),
              discover: resource('discover').optional(guard),
              denied: resource('denied').optional((item) => item.text()),
            }
            if (type === 'directory') {
              field.object('id', 'path', 'type', 'access', 'discover', 'denied')
              return { ...base, type }
            }
            const onRead = resource('onRead').optional(effects) ?? []
            if (type === 'mail') {
              fileIds.push(id)
              if (resource('inspectNotation').value !== undefined)
                resource('inspectNotation').fail('Scalar notation applies to plain-text files.')
              if (resource('inspectLines').value !== undefined)
                resource('inspectLines').fail('Character lines apply to plain-text files.')
              if (resource('format').value !== undefined)
                resource('format').fail('File formats apply to plain-text files.')
              const messages = await mailMessages(folder + resource('content').asset(true))
              return { ...base, type, messages, onRead }
            }
            fileIds.push(id)
            const content = folder + resource('content').asset()
            const body = await text(content)
            if (body.length > 32_768)
              invalid(content, '', 'Resource text exceeds 32,768 UTF-16 units.')
            const lines = body.split(/\r?\n/u)
            const inspectLines =
              resource('inspectLines').optional((item) => {
                const seen = new Set<number>()
                let points = 0
                return item.list((field) => {
                  const line = field.value
                  if (
                    typeof line !== 'number' ||
                    !Number.isInteger(line) ||
                    !lines[line - 1] ||
                    seen.has(line)
                  )
                    return field.fail(
                      'Expected a unique, nonempty file line number (starting at 1).',
                    )
                  seen.add(line)
                  points += Array.from(lines[line - 1]).length
                  if (points > 256)
                    field.fail('Interactive lines are limited to 256 code points per file.')
                  return line
                })
              }) ?? []
            const inspectNotation =
              resource('inspectNotation').optional((item) => item.bool()) ?? false
            if (inspectNotation) {
              if (inspectLines.length)
                resource('inspectNotation').fail(
                  'Choose either notation links or interactive lines.',
                )
              const invalid = invalidNotation(body)
              if (invalid)
                resource('inspectNotation').fail(
                  `Invalid scalar notation "${invalid}" in ${content}.`,
                )
            }
            const format = resource('format').optional((item) =>
              item.ref(['log', 'evidence'] as const, 'file format'),
            )
            return {
              ...base,
              type: 'file',
              text: body,
              inspectLines,
              inspectNotation,
              onRead,
              format,
            }
          }),
        )
        for (const resource of resources) {
          const parent = parentPath(resource.path)
          if (parent !== '/' && paths.get(parent) !== 'directory')
            get('resources').fail(`${resource.path} requires a directory at ${parent}.`)
        }
        const single =
          (await get('login').optional((item) => binding(item, true))) ??
          (await get('operation').optional((item) => binding(item, false)))
        const operations = single
          ? [single]
          : await Promise.all(
              get('operations').optional((list) => list.list((item) => binding(item, false))) ?? [],
            )
        if (new Set(operations.map(({ command }) => command)).size !== operations.length)
          get('operations').fail('Duplicate puzzle command.')
        const recovery = await Promise.all(
          get('recovery').optional((item) => item.list(recoveryBinding)) ?? [],
        )
        if (new Set(recovery.map(({ command }) => command)).size !== recovery.length)
          get('recovery').fail('Duplicate recovery command.')
        const recoveryCommands = new Set(recovery.map(({ command }) => command))
        if (desk) {
          const role = identity(get('guest')).role
          const filing = recovery.find(({ command }) => command === 'file-scope')
          const flag = filing?.success.find((effect) => effect.type === 'flag')?.flag
          if (
            !flag ||
            !Object.keys(deskArity).every((command) =>
              recoveryCommands.has(command as RecoveryCommand),
            ) ||
            recovery.some(
              ({ command, access }) =>
                access?.roles?.[0] !== role ||
                access?.flag !==
                  (command === 'test-name' || command === 'file-scope' ? undefined : flag),
            )
          )
            get('recovery').fail(
              'The desk role must file the scope before directory work is available.',
            )
        }
        for (const [command, dependency] of [
          ['recover', queueExercise ? 'resume' : 'replay'],
          ['resume', 'queue-view'],
          ['bind-consents', 'fetch-consent'],
          ['ingest', 'quarantine'],
          ['quarantine', 'frame-check'],
          ['frame-check', 'capture'],
          ...(auditLayout ? [] : ([['preview', 'prepare']] as const)),
          ['verify', 'preview'],
          ['commit', 'verify'],
        ] as const) {
          if (recoveryCommands.has(command) && !recoveryCommands.has(dependency))
            get('recovery').fail(`${command} requires ${dependency} on the same host.`)
        }
        for (const effect of [
          ...operations.flatMap((item) => item.success),
          ...recovery.flatMap((item) => item.success),
          ...resources.flatMap((resource) =>
            resource.type === 'directory' ? [] : resource.onRead,
          ),
        ]) {
          if (effect.type === 'resourceLink' && !resources.some(({ id }) => id === effect.resource))
            get('resources').fail(`Unknown linked resource "${effect.resource}" on host "${id}".`)
          if (effect.type === 'operationLink' && !recoveryCommands.has(effect.command))
            get('recovery').fail(`Unknown linked operation "${effect.command}" on host "${id}".`)
        }
        const status =
          get('status').optional((item) =>
            item.list((field) => {
              const row = field.object('label', 'value', 'description', 'after')
              return {
                label: row('label').text(),
                value: row('value').text(),
                description: row('description').optional((item) => item.text()),
                after: row('after').optional((item) => {
                  const after = item.object('flag', 'roles', 'value')
                  const flag = after('flag').optional((field) => field.ref(flags, 'flag'))
                  const access = after('roles').optional((field) =>
                    field.list((role) => role.ref(roles, 'role')),
                  )
                  if (!flag && !access?.length) item.fail('Expected a flag or a role.')
                  return { flag, roles: access, value: after('value').text() }
                }),
              }
            }),
          ) ?? []
        return {
          id,
          name: get('name').text(),
          actionLabel: get('actionLabel').optional((item) => item.text()),
          guest: identity(get('guest')),
          welcome: get('welcome').text(),
          discover: get('discover').optional((item) => item.ref(flags, 'flag')),
          resources,
          operations,
          recovery,
          status,
        }
      }

      const hosts = await Promise.all(get('hosts').list(host))
      const seenMilestones = new Set<string>()
      for (const id of milestoneIds) id.unique(seenMilestones)
      if (!hosts.length) get('hosts').fail('Expected at least one host.')
      if (hosts.every((host) => host.discover))
        get('hosts').fail('At least one host must be initially discoverable.')
      const objective = get('objective').object(
        'text',
        'read',
        'action',
        'handoff',
        'reopenFiled',
        'dossier',
        'message',
        'completionBand',
        'progress',
        'onComplete',
      )
      const read = objective('read').optional((item) => item.ref(fileIds, 'file resource'))
      const handoff = objective('handoff').optional((item) =>
        item.ref(Object.keys(handoffStages) as HandoffStage[], 'report handoff'),
      )
      const reopenFiled = objective('reopenFiled').optional((item) => item.bool())
      if (
        notice
          ? handoff !== 'notice' || reopenFiled !== true
          : handoff === 'notice' || reopenFiled !== undefined
      )
        objective('reopenFiled').fail('Only the scoped notice read can reopen a filed copy.')
      if (brokerExercise && handoff !== 'approvals')
        objective('handoff').fail('A broker exercise requires an approvals report.')
      if (queueExercise && handoff !== 'appeals')
        objective('handoff').fail('A printer exercise requires an appeals report.')
      if (frameExercise && handoff !== 'ingestion')
        objective('handoff').fail('A receiver exercise requires an ingestion report.')
      if (deliveryExercise && handoff !== 'dispatch')
        objective('handoff').fail('A delivery ledger requires a gateway dispatch report.')
      if (indexExercise && handoff !== 'mirror')
        objective('handoff').fail('An index migration requires a reconciliation report.')
      const stage = objective('dossier').optional((item) =>
        item.ref(Object.keys(dossierStages) as DossierStage[], 'dossier stage'),
      )
      if (dossier?.exercise && (!stage || dossier.exercise.kind !== dossierExerciseKinds[stage]))
        objective('dossier').fail('The exercise kind must match this dossier stage.')
      const action = objective('action').optional((item) =>
        item.ref(
          hosts
            .flatMap((host) => host.recovery?.map(({ command }) => command) ?? [])
            .filter(
              (command): command is 'file-directory' | 'commit' =>
                command === (desk ? 'file-directory' : 'commit'),
            ),
          'recovery completion action',
        ),
      )
      if (Boolean(read) === Boolean(action))
        get('objective').fail('Specify one read or action completion trigger.')
      if (desk && action !== 'file-directory')
        objective('action').fail('File the directory to complete the desk incident.')
      if (auditLayout && canonical) {
        const host = hosts.find(({ id }) => id === get('initialHost').value)
        const text = (path: string) => {
          const file = host?.resources.find((resource) => resource.path === path)
          return file?.type === 'file' ? file.text.split(/\r?\n/u) : []
        }
        const samples = text('/samples/preview.txt')
        const controls = text('/samples/controls.txt')
        const scope = text('/plans/8c2f.txt')
        if (
          action !== 'commit' ||
          !recovery?.prior ||
          host?.guest.role !== 'recovery-operator' ||
          !scope.includes(`Rollback snapshot: ${auditLayout.rollbackRevision}`) ||
          !scope.includes(`Live line capacity: ${auditLayout.liveCapacity} UTF-8 bytes`) ||
          !samples.includes(`Probe registration: ${auditLayout.probeRegistration}`) ||
          !controls.includes(`Required reference: ${auditLayout.overrideReference}`) ||
          !canonical.auditSamples.every(({ id, text, capacity }) => {
            const shown = id === 'override' ? text.replaceAll('\u202E', '[U+202E]') : text
            return (id === 'override' ? controls : samples).includes(
              `${id} · ${capacity} UTF-8 bytes · ${shown}`,
            )
          })
        )
          get('objective').fail(
            'The audit scope, print samples and rollback snapshot must match the release fixture.',
          )
      }
      if (stage) {
        const host = hosts.find(({ resources }) => resources.some(({ id }) => id === read))
        const access = host?.resources.find(({ id }) => id === read)?.access
        const gate = access?.flag
        const operation = host?.recovery?.find(({ command }) => command === dossierStages[stage])
        const candidate = host?.recovery?.find(
          ({ command }) => command === dossierCandidate(dossier?.exercise, stage),
        )
        if (
          !dossier ||
          handoff ||
          !gate ||
          !candidate?.invalidates.includes(gate) ||
          !operation?.invalidates.includes(gate) ||
          !operation?.success.some((effect) => effect.type === 'flag' && effect.flag === gate)
        )
          objective('dossier').fail(
            'Expected a read gate opened by the matching dossier operation.',
          )
        if (needleExercise) {
          const cards = host?.resources.find(({ path }) => path === '/tools/word-checks.txt')
          if (!catalogRole(access) || !host?.recovery?.some(({ command }) => command === 'tokens'))
            objective('dossier').fail(
              'The selection report requires the scoped catalog reviewer and the card diagnostic.',
            )
          const lines = cards?.type === 'file' ? cards.text.split(/\r?\n/u) : []
          if (
            !Array.isArray(needleExercise.cards) ||
            !needleExercise.cards.every(({ id, body, segments }) =>
              lines.includes(`${id} · ${body} · ${segments.join(' / ')}`),
            )
          )
            objective('dossier').fail(
              'The word check evidence differs from the validated client cards.',
            )
        }
        if (maskExercise) {
          if (
            !releaseReviewer(access) ||
            !['source', 'map-span', 'json-check', 'surfaces'].every((name) =>
              host?.recovery?.some(({ command }) => command === name),
            )
          )
            objective('dossier').fail(
              'The publication report requires the scoped release reviewer and its inspection commands.',
            )
          const sheet = host?.resources.find(({ path }) => path === '/policy/annotation-notes.txt')
          const lines = sheet?.type === 'file' ? sheet.text.split(/\r?\n/u) : []
          if (
            !Array.isArray(maskExercise.annotations) ||
            !maskExercise.annotations.every(({ record, unit, start, end, note }) =>
              lines.includes(
                `${record} · ${unit === 'utf16' ? 'Body UTF-16' : 'Raw JSON UTF-8'} [${start},${end}) · ${note}`,
              ),
            )
          )
            objective('dossier').fail(
              'The annotation sheet differs from the sealed review windows.',
            )
        }
        if (parcelExercise) {
          const opening = host?.resources.find(({ path }) => path === '/client/opening.txt')
          const log = host?.resources.find(({ path }) => path === '/logs/trial-fixtures.txt')
          const openingText = opening?.type === 'file' ? opening.text : ''
          const logLines = log?.type === 'file' ? log.text.split(/\r?\n/u) : []
          if (
            !deliveryOperator(access) ||
            access?.priorHandoff !== 'publication' ||
            !['targets', 'assets', 'probe-path', 'layout'].every((name) =>
              host?.recovery?.some(({ command }) => command === name),
            ) ||
            !['start.json', 'Été.txt', 'E\u0301te\u0301.txt', 'Report.txt', 'report.txt'].every(
              (leaf) => openingText.includes(leaf),
            ) ||
            !Array.isArray(parcelExercise.placements) ||
            !parcelExercise.placements.every(({ file, path }) =>
              logLines.includes(`${file} · ${path}`),
            )
          )
            objective('dossier').fail(
              'The report scope, client contract and starter transfer evidence must match the parcel layout.',
            )
        }
      }
      if (handoff) {
        const host = hosts.find(({ resources }) => resources.some(({ id }) => id === read))
        const resource = host?.resources.find(({ id }) => id === read)
        const gate = resource?.access?.flag
        const operation = host?.recovery?.find(
          ({ command }) =>
            command ===
            (deliveryExercise
              ? 'retry-delivery'
              : indexExercise
                ? 'index-verify'
                : handoffStages[handoff]),
        )
        const scoped = handoff === 'appeals' || handoff === 'approvals' || handoff === 'notice'
        if (
          !recovery ||
          (!scoped && !recovery.archive) ||
          (handoff === 'approvals' &&
            (!brokerExercise ||
              !resource?.access?.roles?.length ||
              resource.access.priorHandoff !== 'appeals')) ||
          (handoff === 'ingestion' &&
            (!frameExercise ||
              !resource?.access?.roles?.length ||
              resource.access.priorHandoff !== 'dispatch')) ||
          !gate ||
          !operation?.success.some((effect) => effect.type === 'flag' && effect.flag === gate)
        )
          objective('handoff').fail(
            'Expected a read gate opened by the matching handoff operation.',
          )
        if (notice && handoff === 'notice') {
          const { scope, samples } = notice
          const metadata = host?.resources.find(({ path }) => path === `/spool/${scope.notice}.msg`)
          const retained = host?.resources.find(({ path }) => path === '/spool/retained-tests.txt')
          const lines = (item?: Resource) =>
            item?.type === 'file' ? item.text.split(/\r?\n/u) : []
          const message =
            resource?.type === 'mail' && resource.messages.length === 1
              ? resource.messages[0]
              : undefined
          const bindings = [
            `Incident: ${scope.incident}`,
            `Notice: ${scope.notice}`,
            `Scope: ${scope.id}`,
            `Original registration: ${scope.sender}`,
            `Destination registration: ${scope.recipient}`,
            `Writer: ${scope.writer}`,
            `Retained run: ${scope.retainedRun}`,
            `Escrow resource: ${scope.escrowResource}`,
          ]
          if (
            entry.initiallyDiscovered ||
            host?.id !== scope.host ||
            host.guest.role !== 'incident-reviewer' ||
            get('initialHost').value !== scope.host ||
            identity(get('local')).role !== 'guest' ||
            read !== scope.escrowResource ||
            resource?.path !== `/delivered/${scope.notice}.msg` ||
            !reviewRole(resource.access) ||
            resource.access?.flag !== 'released' ||
            hosts.length !== 1 ||
            host.operations.length ||
            host.recovery?.length !== 2 ||
            !operation?.success.some(
              (effect) => effect.type === 'resourceLink' && effect.resource === read,
            ) ||
            !message ||
            message.id !== `message-${scope.notice}` ||
            message.from !== `Registration ${scope.sender}` ||
            message.to !== `Registration ${scope.recipient}` ||
            !bindings.every((line) => lines(metadata).includes(line)) ||
            !bindings.slice(0, 5).every((line) => message.body.split('\n').includes(line))
          )
            objective('handoff').fail(
              'The reviewer, escrow body and queue record must match the exact notice scope.',
            )
          if (
            !lines(retained).includes(`Retained run: ${scope.retainedRun}`) ||
            !samples.every(({ id, input, retained: observations }) => {
              const row = lines(retained).find((line) => line.startsWith(`${id} · `))
              const values = Object.entries(observations).map(([stage, value]) =>
                stage === 'size'
                  ? `size ${value} UTF-8 bytes · ${Number(value) <= 6 ? 'within capacity' : 'over capacity'}`
                  : typeof value === 'boolean'
                    ? `${stage} ${value ? 'present' : 'clear'}`
                    : `${stage} ${value}`,
              )
              return row === [id, input, ...values].join(' · ')
            })
          )
            objective('handoff').fail('The retained sample export differs from the replay fixture.')
        }
        if (handoff === 'approvals' && brokerExercise && canonical) {
          const slips = host?.resources.find(({ path }) => path === '/broker/channels.txt')
          const rows =
            slips?.type === 'file'
              ? slips.text.split(/\r?\n/u).flatMap((line) => {
                  const match = /^(\S+)\s{2,}(\S+)\s{2,}(\S+)\s*$/u.exec(line)
                  return match ? [match.slice(1)] : []
                })
              : []
          const observations = brokerExercise.observations
          if (
            rows.length !== observations.length ||
            !observations.every(({ appeal, intakeKey }) => {
              const registration = canonical.appeals.find(({ id }) => id === appeal)?.registration
              const receipt = canonical.receipts.find(
                (receipt) =>
                  receipt.registration === registration && receipt.verified && !receipt.diagnostic,
              )
              return rows.some(
                ([id, key, spelling]) =>
                  id === appeal && key === intakeKey && spelling === receipt?.channel,
              )
            })
          )
            objective('handoff').fail(
              'The broker channel slips differ from the retained observations.',
            )
        }
        if (handoff === 'appeals' && queueExercise && canonical) {
          const lines = (path: string) => {
            const file = host?.resources.find((resource) => resource.path === path)
            return file?.type === 'file' ? file.text.split(/\r?\n/u) : []
          }
          const { snapshot, titleCheckpoint, printerReceipt, window } = queueExercise
          const ledger = lines('/logs/deployment.log')
          const key = titleCheckpoint.key.map((byte) =>
            byte.toString(16).toUpperCase().padStart(2, '0'),
          )
          if (
            ![
              `Snapshot: ${snapshot}`,
              `Active profile: ${titleCheckpoint.profile}`,
              `Printer ${printerReceipt.printerBatch} / ${printerReceipt.acknowledgedRows} row durably acknowledged / intake ${printerReceipt.intakeRegistration}`,
              `Checkpoint: ${titleCheckpoint.locale} / ${titleCheckpoint.strength} / ${key.join(' ')}`,
              `Replacement service: ${window} rows per response.`,
            ].every((line) => ledger.includes(line))
          )
            objective('handoff').fail(
              'The deployment log differs from the printer receipt or title checkpoint.',
            )
          const snapshotRows = lines('/queue/snapshot.txt').flatMap((line) => {
            const match = /^(AP-\S+)\s+(\S+)\s+(.+)$/u.exec(line)
            return match ? [match.slice(1)] : []
          })
          const handoffRows = lines('/outbox/review-handoff.txt')
          if (
            snapshotRows.length !== canonical.appeals.length ||
            !canonical.appeals.every(({ id, title, registration }) =>
              snapshotRows.some(
                ([rowId, rowRegistration, rowTitle]) =>
                  rowId === id && rowRegistration === registration && rowTitle === title,
              ),
            ) ||
            !canonical.appeals
              .filter(({ diagnostic }) => !diagnostic)
              .every(({ id, registration }) =>
                handoffRows.includes(`${id} → ${registration} · independent review OPEN`),
              )
          )
            objective('handoff').fail(
              'The queue snapshot or handoff differs from the canonical intake records.',
            )
          if (
            resource?.path !== '/outbox/review-handoff.txt' ||
            !supportRole(resource.access) ||
            !supportRole(resource.discover) ||
            gate !== 'appeals_recovered' ||
            resource.discover?.flag !== gate ||
            !host?.recovery?.some(
              ({ command, success }) =>
                command === 'resume' &&
                success.some(
                  (effect) => effect.type === 'flag' && effect.flag === 'replay_verified',
                ),
            )
          )
            objective('handoff').fail(
              'The appeal report must be gated by the support role, traversal and recovery.',
            )
        }
        if (handoff === 'ingestion' && canonical?.archive) {
          const ledger = host?.resources.find(({ path }) => path === '/audit/ack-ledger.txt')
          const rows = ledger?.type === 'file' ? ledger.text.split(/\r?\n/u) : []
          if (
            !canonical.archive.sources.every(({ id, registration, owner, ackDigest }) =>
              rows.includes([id, registration, owner, ackDigest].join(' · ')),
            )
          )
            objective('handoff').fail('The ACK ledger differs from the canonical receipt evidence.')
        }
        if (handoff === 'dispatch' && deliveryExercise && canonical?.archive) {
          const lines = (path: string) => {
            const resource = host?.resources.find((resource) => resource.path === path)
            return resource?.type === 'file' ? resource.text.split(/\r?\n/u) : []
          }
          if (
            !gatewayRole(resource?.access) ||
            resource?.access?.priorHandoff !== 'release' ||
            !host?.recovery?.some(({ command }) => command === 'deliveries') ||
            !host?.recovery?.some(({ command }) => command === 'resolve')
          )
            objective('handoff').fail(
              'The gateway report requires the scoped reviewer and a verified release.',
            )
          const log = lines('/logs/gateway.log')
          if (
            !deliveryExercise.history.every(
              ({
                id,
                receipt,
                profile,
                authority,
                rawPath,
                endpoint,
                transport,
                ownerResult,
                pathResult,
              }) =>
                log.includes(
                  [
                    id,
                    receipt,
                    profile,
                    authority,
                    rawPath,
                    endpoint,
                    transport,
                    `owner ${ownerResult}`,
                    `resource ${pathResult}`,
                  ].join(' · '),
                ),
            )
          )
            objective('handoff').fail('The gateway log differs from the retained delivery ledger.')
          const registry = lines('/registry/endpoints.txt')
          if (
            !canonical.archive.endpoints.every(({ id, owner, host }) =>
              registry.includes([id, owner, host].join(' · ')),
            ) ||
            !canonical.archive.sources.every(({ id, path }) =>
              lines('/outbox/contracts.txt').includes(`${id} resource: ${path}`),
            )
          )
            objective('handoff').fail(
              'The gateway resources differ from the canonical owner and path bindings.',
            )
        }
        if (handoff === 'mirror' && indexExercise && canonical?.archive) {
          const put = host?.recovery?.find(({ command }) => command === 'index-put')
          if (
            !bridgeRole(resource?.access) ||
            resource?.access?.priorHandoff !== 'ingestion' ||
            !gate ||
            !put?.invalidates.includes(gate) ||
            !host?.recovery?.some(({ command }) => command === 'index-view') ||
            !host?.recovery?.some(({ command }) => command === 'identifier')
          )
            objective('handoff').fail(
              'The bridge report requires the scoped reviewer, the index views and verified ingestion.',
            )
          const batch = host?.resources.find(({ path }) => path === '/audit/batch.txt')
          const originals = canonical.archive.sources
            .map(({ archiveId, registration, owner }) => ({
              id: archiveId,
              registration,
              owner,
              label: canonical.registrations.find(({ id }) => id === registration)!.name,
            }))
            .concat(canonical.archive.independent)
          if (
            batch?.type !== 'file' ||
            !originals.every(({ id, registration, owner, label }, index) =>
              batch.text
                .split(/\r?\n/u)
                .includes(
                  [id, registration, owner, label, indexExercise.records[index].handle].join(' · '),
                ),
            )
          )
            objective('handoff').fail(
              'The bridge batch differs from the frozen references and verified original labels.',
            )
        }
      }
      const progress = objective('progress').optional((field) => {
        const get = field.object('steps', 'finish')
        const seen = new Set<string>()
        const steps = get('steps').list((item): CaseStep => {
          const step = item.object('host', 'label', 'status', 'state')
          const hostId = step('host').ref(
            hosts.map(({ id }) => id),
            'host',
          )
          const host = hosts.find(({ id }) => id === hostId)!
          const label = step('label').text()
          const status = step('status').optional((value) => value.text())
          const state = step('state').optional((value) =>
            value.ref(['approval-receipts', 'dossier-candidate'] as const, 'progress state'),
          )
          if (Boolean(status) === Boolean(state)) item.fail('Specify one status or progress state.')
          if (state) {
            const command =
              state === 'approval-receipts'
                ? brokerExercise && 'fetch-consent'
                : stage && dossierCandidate(dossier?.exercise, stage)
            if (!host.recovery?.some((binding) => binding.command === command))
              step('state').fail('This host does not provide the corresponding operation.')
            step('state').unique(seen, `${hostId}/state/${state}`)
            return { host: hostId, label, when: state }
          }
          const matches = host.status.filter(({ label }) => label === status)
          const guard = matches[0]?.after
          if (matches.length !== 1 || !guard)
            return step('status').fail('Expected one matching host status with a condition.')
          step('status').unique(seen, `${hostId}/status/${status}`)
          return { host: hostId, label, when: 'status', guard }
        })
        return { steps, finish: get('finish').text() }
      })
      const onComplete =
        objective('onComplete').optional((field) =>
          field.list((item): ProgressEffect => {
            const type = item.object('type', 'message', 'scenario', 'liveOnly')('type')
            switch (type.value) {
              case 'discover':
                return {
                  type: 'discover',
                  scenario: item.object('type', 'scenario')('scenario').id(),
                }
              case 'deliverMail': {
                const mail = item.object('type', 'message', 'liveOnly')
                return {
                  type: 'deliverMail',
                  message: mail('message').ref(inboxIds, 'inbox message'),
                  liveOnly: mail('liveOnly').optional((field) => field.bool()),
                }
              }
              default:
                return type.fail('Unsupported completion effect.')
            }
          }),
        ) ?? []
      return {
        id: entry.id,
        logicRevision:
          get('logicRevision').optional((item) => item.integer(1, Number.MAX_SAFE_INTEGER)) ?? 1,
        available: entry.available,
        initiallyDiscovered: entry.initiallyDiscovered,
        title: get('title').text(),
        introduction: get('introduction').text(),
        roles,
        flags,
        local: identity(get('local')),
        initialHost: get('initialHost').optional((item) =>
          item.ref(
            hosts.filter((host) => !host.discover).map(({ id }) => id),
            'initially discoverable host',
          ),
        ),
        hosts,
        inbox,
        recovery,
        dossier,
        outputTiming,
        objective: {
          text: objective('text').text(),
          ...(read
            ? { read, handoff, dossier: stage, ...(reopenFiled && { reopenFiled: true as const }) }
            : { action: action! }),
          message: objective('message').text(),
          completionBand: objective('completionBand').optional((item) => item.bool()),
          progress,
          onComplete,
        },
      }
    },

    async campaign(entries: ScenarioEntry[]): Promise<Scenario[]> {
      const scenarios = await Promise.all(entries.map(loader.scenario))
      const reachable = new Set(
        scenarios.filter((item) => item.available && item.initiallyDiscovered),
      )
      const destinations = new Map(scenarios.map((scenario) => [scenario.id, scenario]))
      const messages = new Set<string>()
      for (const [index, scenario] of scenarios.entries()) {
        const file = entries[index].scenario
        if (scenario.recovery?.dataset.kind === 'notice-replay') {
          const relay = scenarios.slice(0, index).find(({ id }) => id === '001-the-relay')
          const trigger = relay?.hosts
            .flatMap(({ resources }) => resources)
            .find(({ id }) => id === relay.objective.read)
          if (
            !relay?.available ||
            !trigger?.access?.roles?.length ||
            !relay.objective.onComplete.some(
              (effect) => effect.type === 'discover' && effect.scenario === scenario.id,
            )
          )
            invalid(
              file,
              'recovery.dataset',
              'The notice scope requires discovery through the protected Relay incident read.',
            )
        }
        if (scenario.dossier) {
          const stage = scenario.objective.dossier
          const prior = scenario.dossier.prior
          const needed = stage && dossierPredecessor[stage]
          const predecessor = scenarios.slice(0, index).find(({ id }) => id === prior)
          if (
            !stage ||
            Boolean(prior) !== Boolean(needed) ||
            (needed &&
              (!predecessor?.available ||
                predecessor.objective.dossier !== needed ||
                predecessor.dossier?.path !== scenario.dossier.path ||
                !predecessor.objective.onComplete.some(
                  (effect) => effect.type === 'discover' && effect.scenario === scenario.id,
                )))
          )
            invalid(
              file,
              'dossier.prior',
              'Expected the preceding stage of this dossier and its discovery link.',
            )
        }
        const prior = scenario.recovery?.prior
        if (prior) {
          const predecessor = scenarios.slice(0, index).find(({ id }) => id === prior)
          if (
            !predecessor?.available ||
            predecessor.recovery?.path !== scenario.recovery?.path ||
            !predecessor.objective.onComplete.some(
              (effect) => effect.type === 'discover' && effect.scenario === scenario.id,
            )
          )
            invalid(
              file,
              'recovery.prior',
              'Expected an earlier recovery scenario with the same dataset and a discovery link.',
            )
          const stage = scenario.objective.handoff
          const precedingData = predecessor.recovery?.dataset
          const needed =
            stage === 'dispatch'
              ? 'commit'
              : stage === 'ingestion'
                ? !precedingData?.kind && precedingData?.exercise?.kind === 'delivery-ledger'
                  ? 'retry-delivery'
                  : 'dispatch'
                : stage === 'mirror'
                  ? 'ingest'
                  : stage === 'approvals'
                    ? 'recover'
                    : 'bind-consents'
          if (
            (stage === 'dispatch' || stage === 'ingestion' || stage === 'mirror') &&
            (predecessor.recovery?.archive !== scenario.recovery?.archive ||
              (stage === 'dispatch' && predecessor.objective.action !== 'commit') ||
              (stage === 'ingestion' && predecessor.objective.handoff !== 'dispatch') ||
              (stage === 'mirror' && predecessor.objective.handoff !== 'ingestion'))
          ) {
            invalid(file, 'recovery.prior', 'Expected the preceding stage of this archive.')
          }
          if (
            !predecessor.hosts.some((host) =>
              host.recovery?.some(({ command }) => command === needed),
            )
          )
            invalid(file, 'recovery.prior', `The predecessor must produce a ${needed} handoff.`)
        } else if (
          (scenario.objective.handoff &&
            !['appeals', 'notice'].includes(scenario.objective.handoff)) ||
          scenario.hosts.some((host) =>
            host.recovery?.some(
              ({ command }) => command === 'bind-consents' || command === 'prepare',
            ),
          )
        ) {
          invalid(file, 'recovery.prior', 'An earlier recovery handoff is required.')
        }
        for (const { id } of scenario.inbox?.messages ?? []) {
          if (messages.has(id)) invalid(file, 'inbox', `Duplicate campaign message "${id}".`)
          messages.add(id)
        }
        for (const effect of scenario.objective.onComplete) {
          if (effect.type !== 'discover') continue
          const target = destinations.get(effect.scenario)
          if (!target?.available || scenarios.indexOf(target) <= index)
            invalid(
              file,
              'objective.onComplete',
              `Invalid discovery destination "${effect.scenario}".`,
            )
        }
      }
      for (const scenario of reachable)
        for (const effect of scenario.objective.onComplete)
          if (effect.type === 'discover') reachable.add(destinations.get(effect.scenario)!)
      for (const scenario of scenarios)
        if (scenario.available && !reachable.has(scenario))
          invalid('manifest.json', 'scenarios', `Unreachable scenario "${scenario.id}".`)
      return scenarios
    },
  }
  return loader
}
