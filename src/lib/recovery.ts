import type { WorkspaceTransition } from './engine.ts'

export const deskArity = {
  'test-name': 2,
  'file-scope': 1,
  refs: 0,
  'trace-ref': 2,
  'move-claim': 2,
  'refresh-link': 1,
  'file-directory': 0,
} as const

export const recoveryArity = {
  ...deskArity,
  'route-trial': 3,
  'restore-notice': 2,
  collate: 4,
  replay: 5,
  'queue-view': 0,
  resume: 2,
  recover: 2,
  casing: 2,
  lookup: 2,
  'fetch-consent': 4,
  'bind-consents': 2,
  prepare: 2,
  preview: 4,
  verify: 0,
  commit: 0,
  resolve: 3,
  dispatch: 3,
  deliveries: 0,
  'retry-delivery': 3,
  capture: 2,
  'frame-check': 1,
  quarantine: 2,
  ingest: 0,
  identifier: 2,
  'index-view': 1,
  'index-put': 2,
  'index-verify': 0,
  mirror: 3,
} as const

export type RecoveryCommand = keyof typeof recoveryArity

export const handoffStages = {
  notice: 'restore-notice',
  appeals: 'recover',
  approvals: 'bind-consents',
  dispatch: 'dispatch',
  ingestion: 'ingest',
  mirror: 'mirror',
} as const
export type HandoffStage = keyof typeof handoffStages

export interface Registration {
  id: string
  owner: string
  name: string
  verified: boolean
}

export const recoveryExerciseKinds = [
  'queue-resume',
  'broker-claims',
  'audit-layout',
  'delivery-ledger',
  'frame-recovery',
  'index-migration',
] as const

// Rust validates and interprets the body of each exercise.
export type ExerciseFixture<Kind extends string> = Readonly<
  { version: 1; kind: Kind } & Record<string, unknown>
>

interface BrokerExercise {
  version: 1
  kind: 'broker-claims'
  papers: readonly {
    handle: string
    channel: string
    backing: { kind: 'consent' | 'dry-run'; id: string }
  }[]
  observations: readonly { appeal: string; intakeKey: string; deskKey: string }[]
}

type QueueCollation = {
  profile: string
  locale: 'en-US'
  strength: 'primary'
  key: number[]
}

interface QueueExercise {
  version: 1
  kind: 'queue-resume'
  snapshot: string
  window: 2
  printerReceipt: { printerBatch: string; acknowledgedRows: 1; intakeRegistration: string }
  titleCheckpoint: QueueCollation
}

interface QueueResumeProof {
  cursor: QueueCollation & { snapshot: string; window: 2; printerBatch: string; afterId: string }
  visited: string[]
}

interface AuditLayoutExercise {
  version: 1
  kind: 'audit-layout'
  probeRegistration: string
  overrideReference: string
  liveCapacity: number
  rollbackRevision: string
}

interface DeliveryExercise {
  version: 1
  kind: 'delivery-ledger'
  maxAttempts: 6
  history: {
    id: string
    receipt: string
    profile: 'transitional' | 'nontransitional'
    authority: string
    rawPath: string
    endpoint: string
    transport: 202
    ownerResult: OwnerResult
    pathResult: PathResult
  }[]
}

type OwnerResult = 'unchecked' | 'accepted' | 'rejected'
type PathResult = 'unchecked' | 'matched' | 'miss'

interface DeliveryAttempt {
  receipt: string
  authority: string
  rawPath: string
  canonicalHost: string
  decodedPath: string
  endpoint: string | null
  transport: 202 | null
  ownerResult: OwnerResult
  pathResult: PathResult
  confirmation: DispatchEvidence['routes'][number] | null
}

interface PrintRecipe {
  layout: ('CASE' | 'ID' | 'LABEL' | 'TXT' | 'STATE' | 'ST')[]
  cut: { unit: 'utf16' | 'scalar' | 'egc'; count: number }
  isolation: 'all' | 'rtl' | 'none'
  notation: 'uplus' | 'braced' | 'raw'
}

interface PrintReceipt extends PrintRecipe {
  version: 1
  lines: [string, string]
  digest: string
}

export type RecoveryExercise =
  | BrokerExercise
  | QueueExercise
  | AuditLayoutExercise
  | DeliveryExercise
  | {
      version: 1
      kind: 'index-migration'
      records: { id: string; handle: string; legacyKey: string; modernDraft: string }[]
    }
  | { version: 1; kind: 'frame-recovery'; captureDigest: string }

export interface CanonicalRecoveryDataset {
  kind?: never
  incident: string
  revision: string
  registrations: Registration[]
  appeals: { id: string; registration: string; diagnostic: boolean; title: string }[]
  auditSamples: { id: string; text: string; minimumClusters: number; capacity: number }[]
  receipts: {
    id: string
    registration: string
    owner: string
    channel: string
    verified: boolean
    diagnostic: boolean
  }[]
  archive?: {
    sources: OutboxReceipt[]
    endpoints: { id: string; owner: string; host: string }[]
    independent: {
      id: string
      registration: string
      owner: string
      label: string
      digest: string
      verified: boolean
    }[]
  }
  exercise?: RecoveryExercise
}

const headerStages = ['hold', 'strip', 'lookup'] as const
const envelopeStages = ['size', 'guard', 'resolve'] as const
type HeaderStage = (typeof headerStages)[number]
type EnvelopeStage = (typeof envelopeStages)[number]

export interface NoticeScope {
  id: string
  incident: string
  notice: string
  host: string
  sender: string
  recipient: string
  writer: string
  retainedRun: string
  escrowResource: string
}

export interface NoticeDataset {
  version: 1
  kind: 'notice-replay'
  incident: string
  revision: string
  scope: NoticeScope
  samples: ({ id: string; input: string } & (
    | { branch: 'header'; retained: { hold?: boolean; lookup?: string } }
    | { branch: 'envelope'; retained: { size?: number; guard?: boolean; resolve?: string } }
  ))[]
}

interface RestoredNoticeCopy {
  notice: string
  incident: string
  recipient: string
  headerOrder: HeaderStage[]
  envelopeOrder: EnvelopeStage[]
  fixtureRevision: string
}

type DeskHolder = { registration: string; owner: string }
type DeskIntake = { notice: string; body: string; holder: DeskHolder }
type DeskProfile = 'exact' | 'nfc' | 'nfd' | 'visual'
type ClaimLocation = 'shared' | 'scoped'

export interface DeskDataset {
  kind: 'desk-incident'
  version: 1
  incident: string
  revision: string
  cut: string
  dispatchHeld: boolean
  registrations: { id: string; owner: string; name: string; verified: boolean }[]
  witnesses: { id: 'A' | 'B' | 'C'; input: string; registration: string }[]
  notices: { id: string; body: string; intake?: DeskIntake }[]
  claims: {
    issue: string
    desk: 'east' | 'west'
    bookmark: string
    holder: DeskHolder
    approval: string
    saved: string
  }[]
  approvals: Approval[]
  control: { bookmark: string; holder: DeskHolder; saved: string }
}

export type RecoveryDataset = CanonicalRecoveryDataset | NoticeDataset | DeskDataset

export type RecoveryContext = Readonly<
  Record<string, unknown> & {
    notice?: RestoredNoticeCopy
    deskIncident?: {
      scope: {
        incident: string
        revision: string
        cut: string
        profile: DeskProfile
        admitted: [DeskIntake, DeskIntake]
        unresolved: string
      }
      directory: {
        locations: [ClaimLocation, ClaimLocation]
        links: [string, string]
        filed: boolean
      }
    }
    queueResume?: QueueResumeProof
    auditLayout?: { recipe: PrintRecipe; dryRun?: string | null }
    deliveryLedger?: { releaseDigest: string; attempts: DeliveryAttempt[] }
    indexMigration?: { ingestionDigest: string; keys: Record<string, string> }
    brokerClaims?: BrokerClaim[]
    frameRecovery?: {
      incident: string
      captureDigest: string
      intervals: { prefix: number; end: number }[]
      cursor: number
    }
  }
>

interface BrokerClaim extends Approval {
  appeal: string
  handle: string
  intakeKey: string
  deskKey: string
}

interface Approval {
  registration: string
  owner: string
  receipt: string
}

interface OutboxReceipt {
  id: string
  registration: string
  owner: string
  archiveId: string
  payload: string
  digest: string
  endpoint: string
  path: string
  status: 'QUEUED'
  ackMarker: string
  ackDigest: string
}

interface RestoredIdentity {
  canonical: string
  name: string
  approval: Approval
}

interface DispatchEvidence {
  release: { identities: RestoredIdentity[]; outbox: OutboxReceipt[] }
  routes: { receipt: string; endpoint: string; host: string; path: string; status: number }[]
  capture: number[]
  captureDigest: string
}

interface IngestionEvidence {
  dispatch: DispatchEvidence
  frames: {
    offset: number
    payload: number[]
    digest: string
    disposition:
      | { kind: 'heartbeat' }
      | { kind: 'quarantined'; offset: number; length: number }
      | {
          kind: 'accepted'
          receipt: string
          registration: string
          owner: string
          sourceDigest: string
        }
  }[]
}

interface MirrorEvidence {
  ingestion: IngestionEvidence
  records: {
    id: string
    registration: string
    owner: string
    rawLabel: string
    displayLabel: string
    rawDigest: string
    sourceDigest: string
    handle: string
    searchLegacy: string
    searchModern: string
  }[]
  searchVersion: string
  legacyReferences: Record<string, string>
  legacySearch: Record<string, string[]>
  modernSearch: Record<string, string[]>
}

export type Handoff = {
  version: 1
  incident: string
  revision: string
} & (
  | { kind: 'notice'; restoredCopy: RestoredNoticeCopy }
  | { kind: 'appeals'; records: string[] }
  | { kind: 'approvals'; approvals: Approval[] }
  | {
      kind: 'release'
      identities: RestoredIdentity[]
      outbox?: OutboxReceipt[]
      print?: PrintReceipt
    }
  | { kind: 'dispatch'; evidence: DispatchEvidence }
  | { kind: 'ingestion'; evidence: IngestionEvidence }
  | { kind: 'mirror'; evidence: MirrorEvidence }
)

export interface RecoveryRequest {
  version: 1
  dataset: RecoveryDataset
  command:
    | RecoveryCommand
    | 'review-consents'
    | 'review-frames'
    | 'review-queue'
    | 'review-layout'
    | 'review-deliveries'
    | 'review-index'
    | 'bind'
    | 'probe'
    | 'deframe'
  args: string[]
  context?: RecoveryContext
  prior?: Handoff
  noticeScope?: NoticeScope
  committed?: Handoff
  staged?: Extract<Handoff, { kind: 'ingestion' | 'appeals' | 'dispatch' | 'mirror' }>
  direct?: boolean
}

export interface RecoveryRow {
  label: string
  fields: string[]
  details?: string[]
  serialized?: string
  copyLabel?: string
  source?: {
    before: string
    hit: string
    after: string
    coordinates: {
      utf8: [number, number]
      utf16: [number, number]
      scalars: [number, number]
      graphemes: [number, number]
      exactGraphemes: boolean
    }
  }
  inspect?: string[]
  audit?: boolean
  hex?: {
    offset: number
    bytes: number[]
    chunkStart: boolean
    highlight?: [number, number]
    decimalOffsets?: boolean
  }
  transfer?: { label: string; text: string }
}

export interface RecoveryReport {
  solved: boolean
  checks: { id: string; actual: boolean; expected: boolean; passed: boolean }[]
  declaredChecks: string[]
  rows: RecoveryRow[]
  context: RecoveryContext
  handoff?: Handoff
  transition?: WorkspaceTransition
}

export function handoffRows(handoff: Handoff): RecoveryRow[] {
  switch (handoff.kind) {
    case 'appeals':
      return handoff.records.map((id) => ({ label: 'Verified appeal', fields: [id] }))
    case 'approvals':
      return handoff.approvals.map(({ registration, receipt, owner }) => ({
        label: registration,
        fields: [receipt, owner],
      }))
    case 'dispatch':
      return handoff.evidence.routes.map(({ receipt, endpoint, host, path }) => ({
        label: receipt,
        fields: [endpoint, host, path],
      }))
    case 'ingestion':
      return handoff.evidence.frames.flatMap(({ offset, digest, disposition }) =>
        disposition.kind === 'accepted'
          ? [{ label: disposition.receipt, fields: [disposition.registration, digest] }]
          : disposition.kind === 'quarantined'
            ? [{ label: 'Quarantined frame', fields: [String(offset), digest] }]
            : [],
      )
    case 'mirror':
      return handoff.evidence.records.map(({ id, handle, displayLabel, owner }) => ({
        label: id,
        fields: [handle, displayLabel, owner],
      }))
    default:
      return []
  }
}

export function validPrintReceipt(print?: PrintReceipt) {
  return (
    print?.version === 1 &&
    Array.isArray(print.layout) &&
    print.layout.length === 3 &&
    [
      ['CASE', 'ID'],
      ['LABEL', 'TXT'],
      ['STATE', 'ST'],
    ].every((aliases) => print.layout.some((alias) => aliases.includes(alias))) &&
    ['utf16', 'scalar', 'egc'].includes(print.cut?.unit) &&
    Number.isInteger(print.cut.count) &&
    print.cut.count >= 1 &&
    print.cut.count <= 64 &&
    ['all', 'rtl', 'none'].includes(print.isolation) &&
    ['uplus', 'braced', 'raw'].includes(print.notation) &&
    Array.isArray(print.lines) &&
    print.lines.length === 2 &&
    print.lines.every((line) => typeof line === 'string' && line.length > 0 && line.length <= 48) &&
    typeof print.digest === 'string' &&
    /^[a-f0-9]{64}$/u.test(print.digest)
  )
}

export function sameApprovalHandoff(checked?: Handoff, stored?: Handoff): boolean {
  return (
    checked?.kind === 'approvals' &&
    stored?.kind === 'approvals' &&
    checked.version === stored.version &&
    checked.incident === stored.incident &&
    checked.revision === stored.revision &&
    checked.approvals.length === stored.approvals.length &&
    checked.approvals.every(({ registration, owner, receipt }, index) => {
      const approval = stored.approvals[index]
      return (
        registration === approval.registration &&
        owner === approval.owner &&
        receipt === approval.receipt
      )
    })
  )
}

export function sameAppealHandoff(checked?: Handoff, stored?: Handoff): boolean {
  return (
    checked?.kind === 'appeals' &&
    stored?.kind === 'appeals' &&
    checked.version === stored.version &&
    checked.incident === stored.incident &&
    checked.revision === stored.revision &&
    checked.records.length === stored.records.length &&
    checked.records.every((id, index) => id === stored.records[index])
  )
}

export function validNoticeCopy(copy?: RestoredNoticeCopy): boolean {
  const text = (value: unknown) => typeof value === 'string' && value.length > 0
  const order = (value: unknown, stages: readonly string[]) =>
    Array.isArray(value) &&
    value.length === stages.length &&
    stages.every((stage) => value.includes(stage))
  return Boolean(
    copy &&
    [copy.notice, copy.incident, copy.recipient, copy.fixtureRevision].every(text) &&
    order(copy.headerOrder, headerStages) &&
    order(copy.envelopeOrder, envelopeStages),
  )
}

export function sameNoticeHandoff(checked?: Handoff, stored?: Handoff): boolean {
  if (checked?.kind !== 'notice' || stored?.kind !== 'notice') return false
  const a = checked.restoredCopy
  const b = stored.restoredCopy
  return (
    checked.version === stored.version &&
    checked.incident === stored.incident &&
    checked.revision === stored.revision &&
    a.notice === b.notice &&
    a.incident === b.incident &&
    a.recipient === b.recipient &&
    a.fixtureRevision === b.fixtureRevision &&
    a.headerOrder.every((stage, index) => stage === b.headerOrder[index]) &&
    a.envelopeOrder.every((stage, index) => stage === b.envelopeOrder[index])
  )
}
