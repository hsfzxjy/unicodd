import type { Program } from '../types.ts'
import type {
  HandoffStage,
  CanonicalRecoveryDataset,
  RecoveryCommand,
  RecoveryDataset,
} from './recovery.ts'
import type { DossierCommand, DossierExercise, DossierStage } from './dossier.ts'
import type { Action } from './runtime.ts'
import type { ArgumentInspector } from './argument-inspectors.ts'

export interface Identity {
  user: string
  role: string
}

export interface Guard {
  roles?: string[]
  flag?: string
  priorHandoff?:
    'appeals' | 'approvals' | 'release' | 'dispatch' | 'ingestion' | 'selection' | 'publication'
}

export type CaseStep = { host: string; label: string } & (
  { when: 'status'; guard: Guard } | { when: 'approval-receipts' | 'dossier-candidate' }
)

export const puzzleArity = { login: 1, route: 2, reconcile: 1, reconstruct: 2 } as const
export type PuzzleCommand = keyof typeof puzzleArity

export interface PuzzleField {
  input: string
  label: string
  initial: string
  fixed?: string
  kind?: 'text' | 'payload' | 'json'
  inspectors?: ArgumentInspector[]
}

export type ProgressEffect =
  | { type: 'discover'; scenario: string }
  | { type: 'deliverMail'; message: string; liveOnly?: boolean }

export interface Milestone {
  id: string
  title: string
  text: string
}

export type Effect =
  | { type: 'session'; identity: Identity; milestone?: Milestone }
  | { type: 'flag'; flag: string; milestone?: Milestone }
  | { type: 'clearFlag'; flag: string }
  | { type: 'message'; text: string }
  | { type: 'deliverMail'; message: string }
  | { type: 'resourceLink'; resource: string }
  | { type: 'operationLink'; command: RecoveryCommand | DossierCommand }

export interface MailMessage {
  id: string
  from: string
  to: string
  subject: string
  date?: string
  body: string
}

export type FileFormat = 'log' | 'evidence'

interface ResourceBase {
  id: string
  path: string
  discover?: Guard
  access?: Guard
  denied?: string
}

export type Resource = ResourceBase &
  (
    | { type: 'directory' }
    | ({ onRead: Effect[] } & (
        | {
            type: 'file'
            text: string
            inspectLines: number[]
            inspectNotation: boolean
            format?: FileFormat
          }
        | { type: 'mail'; messages: MailMessage[] }
      ))
  )

export interface PuzzleBinding {
  command: PuzzleCommand
  actionLabel: string
  submitLabel: string
  label: string
  fields: PuzzleField[]
  program: Program
  access?: Guard
  success: Effect[]
  failure: string
  rejected: { check: string; message: string; stage?: string }[]
}

export interface RecoveryBinding extends Omit<PuzzleBinding, 'command' | 'program'> {
  command: RecoveryCommand | DossierCommand
  quick: boolean
  invalidates: string[]
}

export type OperationBinding = PuzzleBinding | RecoveryBinding
export type OperationCommand = OperationBinding['command']

export interface OutputPause {
  afterRows: number
  minMs: number
  maxMs: number
}

export interface Host {
  id: string
  name: string
  actionLabel?: string
  guest: Identity
  welcome: string
  discover?: string
  resources: Resource[]
  operations: PuzzleBinding[]
  recovery?: RecoveryBinding[]
  status: {
    label: string
    value: string
    description?: string
    after?: Guard & { value: string }
  }[]
}

export interface Scenario {
  id: string
  logicRevision?: number
  title: string
  available: boolean
  initiallyDiscovered: boolean
  introduction: string
  roles: string[]
  flags: string[]
  local: Identity
  initialHost?: string
  hosts: Host[]
  inbox?: { messages: MailMessage[]; initial: string[] }
  recovery?: { path: string } & (
    | {
        dataset: CanonicalRecoveryDataset
        source: string
        prior?: string
        archive?: string
        exercisePath?: string
      }
    | {
        dataset: Extract<RecoveryDataset, { kind: 'notice-replay' | 'desk-incident' }>
        source?: never
        prior?: never
        archive?: never
        exercisePath?: never
      }
  )
  dossier?: {
    path: string
    dataset: unknown
    snapshot: string
    prior?: string
    exercisePath?: string
    exercise?: DossierExercise
  }
  outputTiming?: Partial<Record<Action['type'], OutputPause[]>>
  objective: (
    | {
        read: string
        handoff?: HandoffStage
        dossier?: DossierStage
        reopenFiled?: true
        action?: never
      }
    | {
        read?: never
        handoff?: never
        dossier?: never
        reopenFiled?: never
        action: RecoveryCommand
      }
  ) & {
    text: string
    message: string
    completionBand?: boolean
    progress?: { steps: CaseStep[]; finish: string }
    onComplete: ProgressEffect[]
  }
}

export function levelRevision(scenario: Scenario): string {
  const {
    available: _available,
    initiallyDiscovered: _initial,
    outputTiming: _timing,
    dossier,
    ...material
  } = scenario
  const stage = scenario.objective.dossier
  const dataset = dossier?.dataset as Record<string, unknown> | undefined
  // Each stage uses the catalog and only the policies it consumes.
  const { publication, parcel, ...catalog } = dataset ?? {}
  const puzzle = {
    ...material,
    dossier: dossier && {
      ...dossier,
      dataset: {
        ...catalog,
        ...(stage !== 'selection' && { publication }),
        ...(stage === 'bundle' && { parcel }),
      },
    },
  }
  return materialFingerprint(puzzle)
}

export function materialFingerprint(data: unknown): string {
  const json = JSON.stringify(data, (_, value: unknown) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : value,
  )
  // Use the same fingerprint on secure and plain HTTP origins.
  let hash = 0xcbf29ce484222325n
  for (const byte of new TextEncoder().encode(json))
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n)
  return hash.toString(16).padStart(16, '0')
}

export function parentPath(path: string): string {
  return path.slice(0, path.lastIndexOf('/')) || '/'
}
