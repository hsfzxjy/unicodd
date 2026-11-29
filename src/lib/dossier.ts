import type { WorkspaceTransition } from './engine.ts'
import type { ExerciseFixture, RecoveryRow } from './recovery.ts'
import type { Scenario } from './scenario.ts'
import { unpairedSurrogate } from './unicode.ts'

export const dossierArity = {
  search: 3,
  tokens: 3,
  select: 0,
  source: 2,
  'map-span': 3,
  'json-check': 1,
  redact: 3,
  patch: 2,
  surfaces: 1,
  audit: 0,
  targets: 0,
  'probe-path': 3,
  assets: 1,
  extract: 2,
  roundtrip: 0,
} as const
export type DossierCommand = keyof typeof dossierArity

export const dossierStages = {
  selection: 'select',
  publication: 'audit',
  bundle: 'roundtrip',
} as const
export const dossierCandidates = {
  selection: 'search',
  publication: 'redact',
  bundle: 'extract',
} as const
export function dossierCandidate(exercise: DossierExercise | undefined, stage: DossierStage) {
  return exercise?.kind === 'mask-patches' ? 'patch' : dossierCandidates[stage]
}
export const dossierPredecessor: Partial<Record<DossierStage, DossierStage>> = {
  publication: 'selection',
  bundle: 'publication',
}
export type DossierStage = keyof typeof dossierStages

export const dossierExerciseKinds = {
  selection: 'needle-rule',
  publication: 'mask-patches',
  bundle: 'parcel-layout',
} as const satisfies Record<DossierStage, string>

export type DossierExercise =
  | { version: 1; kind: 'needle-rule'; cards: { id: string; body: string; segments: string[] }[] }
  | {
      version: 1
      kind: 'mask-patches'
      annotations: {
        record: string
        unit: 'utf16' | 'json'
        start: number
        end: number
        note: string
        sourceDigest: string
      }[]
    }
  | ExerciseFixture<'parcel-layout'>

export function isDossierCommand(command: string): command is DossierCommand {
  return Object.hasOwn(dossierArity, command)
}

export interface DossierReceipt {
  version: 1 | 2
  snapshot: string
  selection: string[]
  digest: string
  publication?: { digest: string } & (
    { args: string[]; patches?: never } | { patches: DossierPatch[]; args?: never }
  )
  bundle?: { args: string[]; digest: string }
}

export interface DossierPatch {
  record: string
  startByte: number
  endByte: number
  style: 'marker' | 'omit'
}

export function validPatchTable(value: unknown): value is DossierPatch[] {
  return (
    Array.isArray(value) &&
    value.length <= 4 &&
    Array.from(value).every(
      (patch: DossierPatch, index, rows) =>
        patch &&
        typeof patch === 'object' &&
        Object.keys(patch).length === 4 &&
        typeof patch.record === 'string' &&
        /^[a-zA-Z0-9_-]{1,64}$/u.test(patch.record) &&
        (index === 0 || rows[index - 1].record < patch.record) &&
        Number.isInteger(patch.startByte) &&
        Number.isInteger(patch.endByte) &&
        patch.startByte >= 0 &&
        patch.startByte < patch.endByte &&
        patch.endByte <= 4096 &&
        (patch.style === 'marker' || patch.style === 'omit'),
    )
  )
}

export function validDossierReceipt(
  receipt: DossierReceipt | undefined,
  snapshot: string,
  stage: DossierStage,
  version?: DossierReceipt['version'],
): receipt is DossierReceipt {
  return (
    (receipt?.version === 1 || receipt?.version === 2) &&
    (version === undefined || receipt.version === version) &&
    receipt.snapshot === snapshot &&
    validDigest(receipt.digest) &&
    validArguments(receipt.selection, 3) &&
    (stage === 'selection'
      ? receipt.publication === undefined
      : validDigest(receipt.publication?.digest) &&
        (receipt.publication?.patches === undefined
          ? validArguments(receipt.publication?.args, dossierArity.redact)
          : receipt.version === 2 &&
            receipt.publication.args === undefined &&
            validPatchTable(receipt.publication.patches) &&
            receipt.publication.patches.length === 4)) &&
    (stage === 'bundle'
      ? validDigest(receipt.bundle?.digest) &&
        validArguments(receipt.bundle?.args, dossierArity.extract)
      : receipt.bundle === undefined)
  )
}

export function validDigest(value: unknown) {
  return typeof value === 'string' && /^[0-9a-f]{64}$/u.test(value)
}

export function dossierReview(
  scenario: Scenario,
  receipt: DossierReceipt,
  prior?: DossierReceipt,
): DossierRequest {
  const stage = scenario.objective.dossier!
  const patches = stage === 'publication' ? receipt.publication?.patches : undefined
  return {
    version: 1,
    dataset: scenario.dossier!.dataset,
    exercise: scenario.dossier!.exercise,
    command: dossierStages[stage],
    args: [],
    candidate: stage === 'selection' ? receipt.selection : receipt[stage]!.args,
    patches,
    patchSelection: patches && receipt.digest,
    prior,
  }
}

export function sameReceipt(checked: DossierReceipt | null, stored: DossierReceipt) {
  const sameArgs = (left?: string[], right?: string[]) =>
    JSON.stringify(left) === JSON.stringify(right)
  const left = checked?.publication?.patches
  const right = stored.publication?.patches
  return (
    checked?.version === stored.version &&
    checked?.snapshot === stored.snapshot &&
    checked?.digest === stored.digest &&
    sameArgs(checked.selection, stored.selection) &&
    checked.publication?.digest === stored.publication?.digest &&
    sameArgs(checked.publication?.args, stored.publication?.args) &&
    ((left === undefined && right === undefined) ||
      (left &&
        right &&
        left.length === right.length &&
        left.every(({ record, startByte, endByte, style }, index) => {
          const patch = right[index]
          return (
            record === patch.record &&
            startByte === patch.startByte &&
            endByte === patch.endByte &&
            style === patch.style
          )
        }))) &&
    checked.bundle?.digest === stored.bundle?.digest &&
    sameArgs(checked.bundle?.args, stored.bundle?.args)
  )
}

export function stagesDossierCandidate(command: DossierCommand) {
  return (
    command === 'patch' ||
    Object.values(dossierCandidates).some((candidate) => candidate === command)
  )
}

export function validArguments(value: unknown, count: number): value is string[] {
  return (
    Array.isArray(value) &&
    value.length === count &&
    Array.from(value).every(
      (item) =>
        typeof item === 'string' && item.length <= 2048 && unpairedSurrogate(item) === undefined,
    )
  )
}

export interface DossierRequest {
  version: 1
  dataset: unknown
  exercise?: DossierExercise
  command: DossierCommand | 'review-patches'
  args: string[]
  candidate?: string[]
  prior?: DossierReceipt
  patches?: DossierPatch[]
  patchSelection?: string
}

export interface DossierReport {
  solved: boolean
  checks: { id: string; passed: boolean }[]
  declaredChecks: string[]
  rows: RecoveryRow[]
  candidate: string[] | null
  handoff: DossierReceipt | null
  patches?: DossierPatch[]
  patchSelection?: string
  transition?: WorkspaceTransition
}
