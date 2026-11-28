import type { WorkspaceTransition } from './engine.ts'

export const recoveryArity = {
  collate: 4,
  replay: 5,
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
  capture: 2,
  'frame-check': 1,
  quarantine: 2,
  ingest: 0,
  identifier: 2,
  mirror: 3,
} as const

export type RecoveryCommand = keyof typeof recoveryArity

export const handoffStages = {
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

export type RecoveryExercise =
  | BrokerExercise
  | { version: 1; kind: 'frame-recovery'; captureDigest: string }
  | ExerciseFixture<
      Exclude<(typeof recoveryExerciseKinds)[number], 'broker-claims' | 'frame-recovery'>
    >

export interface CanonicalRecoveryDataset {
  kind?: never
  incident: string
  revision: string
  registrations: Registration[]
  appeals: { id: string; registration: string; diagnostic: boolean }[]
  receipts: {
    id: string
    registration: string
    owner: string
    channel: string
    verified: boolean
    diagnostic: boolean
  }[]
  archive?: { sources: OutboxReceipt[] }
  exercise?: RecoveryExercise
}

export type RecoveryDataset =
  | CanonicalRecoveryDataset
  | {
      version: 1
      kind: 'notice-replay'
      incident: string
      revision: string
      scope: unknown
      samples: unknown
    }

export type RecoveryContext = Readonly<
  Record<string, unknown> & {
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
  | { kind: 'appeals'; records: string[] }
  | { kind: 'approvals'; approvals: Approval[] }
  | { kind: 'release'; identities: RestoredIdentity[]; outbox?: OutboxReceipt[] }
  | { kind: 'dispatch'; evidence: DispatchEvidence }
  | { kind: 'ingestion'; evidence: IngestionEvidence }
  | { kind: 'mirror'; evidence: MirrorEvidence }
)

export interface RecoveryRequest {
  version: 1
  dataset: RecoveryDataset
  command: RecoveryCommand | 'review-consents' | 'review-frames' | 'bind' | 'probe' | 'deframe'
  args: string[]
  context?: RecoveryContext
  prior?: Handoff
  committed?: Handoff
  staged?: Extract<Handoff, { kind: 'ingestion' }>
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
