import {
  forms,
  type Engine,
  type EngineError,
  type Normalization,
  type Result,
  type ScalarDetails,
} from '../types.ts'
import { createCampaign, validHandoff } from './campaign.ts'
import {
  actionCommand,
  commandDefinition,
  commandRegistry,
  isConsoleCommand,
  operationArity,
  scopedConsoleCommand,
} from './commands.ts'
import {
  dossierArity,
  dossierCandidate,
  dossierReview,
  dossierStages,
  isDossierCommand,
  sameReceipt,
  stagesDossierCandidate,
  validArguments,
  validDossierReceipt,
  validDigest,
  validPatchTable,
  validPlacementTable,
  type DossierCommand,
  type DossierReceipt,
  type DossierPatch,
  type DossierPlacement,
} from './dossier.ts'
import {
  handoffRows,
  sameAppealHandoff,
  sameApprovalHandoff,
  sameNoticeHandoff,
  validPrintReceipt,
  type Handoff,
  type RecoveryCommand,
  type RecoveryContext,
  type RecoveryRow,
} from './recovery.ts'
import {
  materialFingerprint,
  parentPath,
  type CaseStep,
  type Effect,
  type FileFormat,
  type Guard,
  type Host,
  type Identity,
  type MailMessage,
  type Milestone,
  type Resource,
  type Scenario,
} from './scenario.ts'
import { describe, lookup, scalarCategory, unpairedSurrogate, type Point } from './unicode.ts'

export type ConsoleAction = (
  | { type: 'hosts' | 'campaign' | 'help' }
  | { type: 'connect'; host: string }
  | { type: 'mail'; id?: string }
  | { type: 'scenario'; id: string }
) & { scope?: 'local' }

export type Action =
  | ConsoleAction
  | { type: 'whoami' | 'logout' | 'clear' | 'reset' | 'resetCampaign' }
  | { type: 'ls'; path?: string; host?: string }
  | { type: 'cat'; path: string; host?: string }
  | { type: 'login'; alias?: string }
  | { type: 'reconcile'; payload?: string }
  | { type: 'route' | 'reconstruct' | RecoveryCommand | DossierCommand; payloads?: string[] }
  | { type: 'inspect'; character?: string }
  | { type: 'copy'; text: string }
  | { type: 'insertCommand'; text: string }
  | { type: 'editPayload'; mode: 'insert' | 'replace'; text: string }
  | { type: 'invalid'; message: string }

export interface Link {
  label: string
  detail?: string
  resourceType?: Resource['type']
  tracking?: { kind: 'host' | 'mail' | 'resource'; key: string }
  action: Action
  children?: Link[]
}

export interface Inspection {
  kind: 'inspection'
  point: Point
  category?: string
  details: Result<ScalarDetails>
  normalization: { form: Normalization; result: Result<string> }[]
}

export interface ProgressTransition extends Milestone {
  scenario: string
  scope: 'subobjective' | 'scenario'
  action: Action['type']
}

export type Output =
  | { kind: 'message'; text: string; narrative?: true }
  | { kind: 'error' | 'auth'; text: string }
  | { kind: 'objective'; text: string; progress?: ProgressTransition }
  | { kind: 'milestone'; text: string; progress: ProgressTransition }
  | { kind: 'listing'; path?: string; title?: string; empty?: string; links: Link[] }
  | {
      kind: 'file'
      path: string
      text: string
      inspectLines: number[]
      inspectNotation: boolean
      format?: FileFormat
    }
  | { kind: 'mail'; path?: string; messages: MailMessage[] }
  | { kind: 'mailNotice' }
  | { kind: 'help'; connected: boolean; commands: string[] }
  | { kind: 'report'; rows: RecoveryRow[] }
  | Inspection

export interface Session {
  updatedLevels: string[]
  host?: Host
  identity: Identity
  flags: readonly string[]
  completed: boolean
  deliveredMail: readonly string[]
  readMail: readonly string[]
  visitedHosts: readonly string[]
  readResources: readonly string[]
  recovery?: Readonly<Record<string, { context: RecoveryContext; handoff?: Handoff }>>
  dossier?: Readonly<Record<string, DossierDraft>>
}

interface CaseStepStatus {
  label: string
  complete: boolean
  detail?: string
}

export interface CaseProgress {
  steps: CaseStepStatus[]
  completed: number
  nextIndex: number
}

interface DossierDraft {
  snapshot: string
  candidate?: string[]
  patches?: DossierPatch[]
  patchSelection?: string
  placements?: DossierPlacement[]
  placementPublication?: string
  receipt?: DossierReceipt
}

export interface RuntimeSnapshot {
  host?: string
  identity: Identity
  flags: readonly string[]
  completed: boolean
  recovery?: Session['recovery']
  dossier?: Session['dossier']
  dataset?: { incident: string; revision: string }
  priorBinding?: string
}

export function linkStatus(
  link: Link,
  state: Pick<Session, 'visitedHosts' | 'readMail' | 'readResources'>,
): 'New' | 'Unread' | 'Read' | undefined {
  const tracking = link.tracking
  if (!tracking) return
  if (tracking.kind === 'host') return state.visitedHosts.includes(tracking.key) ? undefined : 'New'
  const read = tracking.kind === 'mail' ? state.readMail : state.readResources
  return read.includes(tracking.key) ? 'Read' : 'Unread'
}

export interface Response {
  output?: Output[]
  transient?: boolean
  clear?: boolean
  compose?: import('./commands.ts').CommandName
  transfer?: Extract<Action, { type: 'copy' | 'editPayload' | 'insertCommand' }>
  enter?: string
}

export function createRuntime(
  scenario: Scenario,
  engine: Engine,
  campaign = createCampaign([scenario]),
  saved?: RuntimeSnapshot,
) {
  const hostKey = (host: Host, destination = scenario.id) => destination + '/' + host.id
  const resourceKey = (host: Host, resource: Resource) => hostKey(host) + '/' + resource.id
  const dossierStage = scenario.objective.dossier
  const needleExercise =
    scenario.dossier?.exercise?.kind === 'needle-rule' ? scenario.dossier.exercise : undefined
  const maskExercise =
    scenario.dossier?.exercise?.kind === 'mask-patches' ? scenario.dossier.exercise : undefined
  const parcelExercise =
    scenario.dossier?.exercise?.kind === 'parcel-layout' ? scenario.dossier.exercise : undefined
  const objectiveResource = scenario.hosts
    .flatMap(({ resources }) => resources)
    .find(({ id }) => id === scenario.objective.read)
  const dossierReportFlag = dossierStage ? objectiveResource?.access?.flag : undefined
  const recoveryDataset = scenario.recovery?.dataset
  const noticeReplay = recoveryDataset?.kind === 'notice-replay' ? recoveryDataset : undefined
  const hasRecoveryExercise = recoveryDataset && !recoveryDataset.kind && recoveryDataset.exercise
  const queueExercise = hasRecoveryExercise && hasRecoveryExercise.kind === 'queue-resume'
  const auditLayout = hasRecoveryExercise && hasRecoveryExercise.kind === 'audit-layout'
  const deliveryExercise = hasRecoveryExercise && hasRecoveryExercise.kind === 'delivery-ledger'
  const indexExercise = hasRecoveryExercise && hasRecoveryExercise.kind === 'index-migration'
  const auditFlags = ['preview_ready', 'plan_verified', 'released']
  const brokerExercise = hasRecoveryExercise && hasRecoveryExercise.kind === 'broker-claims'
  const frameExercise =
    hasRecoveryExercise && hasRecoveryExercise.kind === 'frame-recovery'
      ? hasRecoveryExercise
      : undefined
  const recoveryReview = brokerExercise
    ? 'review-consents'
    : frameExercise
      ? 'review-frames'
      : noticeReplay
        ? 'restore-notice'
        : queueExercise
          ? 'review-queue'
          : deliveryExercise
            ? 'review-deliveries'
            : indexExercise
              ? 'review-index'
              : undefined
  const reportFlags = [
    ...new Set([objectiveResource?.access?.flag, objectiveResource?.discover?.flag]),
  ].filter((flag): flag is string => Boolean(flag))
  const priorBindingRequired =
    (hasRecoveryExercise && scenario.recovery?.prior) ||
    (scenario.dossier?.exercise && scenario.dossier.prior)
  const prior = priorBindingRequired
    ? (campaign.priorHandoff(scenario.id) ?? campaign.priorDossier(scenario.id))
    : undefined
  const priorBinding = prior && materialFingerprint(prior)
  const matchesPrior =
    !priorBindingRequired ||
    ((priorBinding !== undefined || campaign.direct(scenario.id)) &&
      saved?.priorBinding === priorBinding)
  const start = (completed: boolean): Session => {
    const host = scenario.hosts.find(({ id }) => id === scenario.initialHost)
    if (host) campaign.visitHost(hostKey(host))
    const kind = campaign.handoff(scenario.id)?.kind
    const released = kind === 'release'
    const final = host?.recovery?.find(({ command }) => command === scenario.objective.action)
    const archiveReport =
      (kind && kind === scenario.objective.handoff) || campaign.dossierReceipt(scenario.id)
        ? objectiveResource
        : undefined
    return {
      host,
      identity: host?.guest ?? scenario.local,
      flags: released
        ? (final?.success.flatMap((effect) => (effect.type === 'flag' ? [effect.flag] : [])) ?? [])
        : archiveReport && !noticeReplay && !queueExercise && !deliveryExercise && !indexExercise
          ? reportFlags
          : [],
      completed: completed || released || Boolean(archiveReport),
      updatedLevels: campaign.updates,
      deliveredMail: campaign.delivered,
      readMail: campaign.read,
      visitedHosts: campaign.visitedHosts,
      readResources: campaign.readResources,
    }
  }
  let state = start(campaign.completed(scenario.id))
  if (saved && typeof saved.completed === 'boolean' && Array.isArray(saved.flags)) {
    const host = scenario.hosts.find(({ id }) => id === saved.host)
    if (saved.host === undefined || host) {
      const guest = host?.guest ?? scenario.local
      const identities =
        host && matchesPrior
          ? [
              ...host.operations.flatMap(({ success }) => success),
              ...(host.recovery ?? []).flatMap(({ success }) => success),
              ...host.resources.flatMap((resource) =>
                resource.type === 'directory' ? [] : resource.onRead,
              ),
            ].flatMap((effect) => (effect.type === 'session' ? [effect.identity] : []))
          : []
      const recovery =
        recoveryDataset &&
        matchesPrior &&
        saved.dataset?.incident === recoveryDataset.incident &&
        saved.dataset.revision === recoveryDataset.revision &&
        saved.recovery
          ? Object.fromEntries(
              scenario.hosts.flatMap(({ id, recovery }) => {
                const staged = saved.recovery?.[id]
                return recovery?.length &&
                  staged?.context &&
                  typeof staged.context === 'object' &&
                  !Array.isArray(staged.context)
                  ? [
                      [
                        id,
                        {
                          context: brokerExercise
                            ? { ...staged.context, receipts: [] }
                            : staged.context,
                          handoff: validHandoff(staged.handoff) ? staged.handoff : undefined,
                        },
                      ],
                    ]
                  : []
              }),
            )
          : undefined
      state = {
        ...state,
        host,
        identity:
          identities.find(
            ({ user, role }) => user === saved.identity?.user && role === saved.identity.role,
          ) ?? guest,
        flags: matchesPrior
          ? [
              ...new Set([
                ...saved.flags.filter(
                  (flag) =>
                    scenario.flags.includes(flag) &&
                    flag !== dossierReportFlag &&
                    !(queueExercise && flag === 'replay_verified') &&
                    !(auditLayout && auditFlags.includes(flag)) &&
                    !(recoveryReview && reportFlags.includes(flag)),
                ),
                ...(recoveryReview || auditLayout ? state.flags : []),
              ]),
            ]
          : state.flags,
        completed:
          scenario.dossier ||
          noticeReplay ||
          queueExercise ||
          auditLayout ||
          deliveryExercise ||
          indexExercise
            ? campaign.completed(scenario.id)
            : saved.completed,
        recovery,
        dossier:
          matchesPrior && scenario.dossier && dossierStage
            ? Object.fromEntries(
                scenario.hosts.flatMap(({ id }) => {
                  const draft = saved.dossier?.[id]
                  if (draft?.snapshot !== scenario.dossier!.snapshot) return []
                  return [
                    [
                      id,
                      {
                        snapshot: draft.snapshot,
                        candidate: validArguments(
                          draft.candidate,
                          dossierArity[dossierCandidate(scenario.dossier?.exercise, dossierStage)],
                        )
                          ? draft.candidate
                          : undefined,
                        patches:
                          maskExercise && validPatchTable(draft.patches)
                            ? draft.patches
                            : undefined,
                        patchSelection:
                          maskExercise && validDigest(draft.patchSelection)
                            ? draft.patchSelection
                            : undefined,
                        placements:
                          parcelExercise && validPlacementTable(draft.placements)
                            ? draft.placements
                            : undefined,
                        placementPublication:
                          parcelExercise && validDigest(draft.placementPublication)
                            ? draft.placementPublication
                            : undefined,
                        receipt: validDossierReceipt(
                          draft.receipt,
                          draft.snapshot,
                          dossierStage,
                          needleExercise || maskExercise || parcelExercise ? 2 : undefined,
                        )
                          ? draft.receipt
                          : undefined,
                      },
                    ],
                  ]
                }),
              )
            : undefined,
      }
      if (
        dossierReportFlag &&
        campaign.dossierReceipt(scenario.id) &&
        !state.flags.includes(dossierReportFlag)
      ) {
        state = { ...state, flags: [...state.flags, dossierReportFlag] }
      }
    }
  }
  const milestoneKey = (id: string) => scenario.id + '/milestone/' + id
  const reached = (effect: Effect, session: Session) =>
    effect.type === 'flag'
      ? session.flags.includes(effect.flag)
      : effect.type === 'session' && session.identity.role === effect.identity.role
  // Migrate previously reached milestones from an older, still-active host session.
  if (saved && !campaign.completed(scenario.id) && state.host) {
    const { operations, recovery, resources, guest } = state.host
    for (const effect of [
      ...operations.flatMap(({ success }) => success),
      ...(recovery ?? []).flatMap(({ success }) => success),
      ...resources.flatMap((resource) => (resource.type === 'directory' ? [] : resource.onRead)),
    ]) {
      if (
        (effect.type === 'flag' ||
          (effect.type === 'session' && effect.identity.role !== guest.role)) &&
        effect.milestone &&
        reached(effect, state)
      )
        campaign.recordMilestone(milestoneKey(effect.milestone.id))
    }
  }
  let pending: Session | undefined
  const syncInbox = () => {
    state = { ...state, deliveredMail: campaign.delivered, readMail: campaign.read }
  }

  const message = (text: string): Output => ({ kind: 'message', text })
  const narrative = (text: string): Output => ({ kind: 'message', text, narrative: true })
  const error = (text: string): Response => ({ output: [{ kind: 'error', text }] })
  const isTransient = (code: EngineError['code']) =>
    code === 'engine_unavailable' || code === 'evaluation_failure'
  const welcome = (): Output[] => [
    narrative(scenario.introduction),
    ...(state.host ? [narrative(state.host.welcome)] : []),
    ...welcomeMail(),
    ...(state.host ? [] : hosts()),
  ]

  function allows(guard?: Guard): boolean {
    return (
      (!guard?.roles || guard.roles.includes(state.identity.role)) &&
      (!guard?.flag || state.flags.includes(guard.flag)) &&
      (!guard?.priorHandoff || hasPriorHandoff(guard.priorHandoff))
    )
  }

  function hasPriorHandoff(kind: NonNullable<Guard['priorHandoff']>) {
    if (kind === 'publication') {
      const receipt = campaign.priorDossier(scenario.id)
      return Boolean(
        parcelExercise &&
        receipt?.publication?.patches &&
        validDossierReceipt(receipt, scenario.dossier!.snapshot, 'publication', 2),
      )
    }
    if (kind === 'selection') {
      return Boolean(
        maskExercise &&
        validDossierReceipt(
          campaign.priorDossier(scenario.id),
          scenario.dossier!.snapshot,
          'selection',
          2,
        ),
      )
    }
    const incoming = campaign.priorHandoff(scenario.id)
    if (
      !recoveryDataset ||
      recoveryDataset.kind ||
      incoming?.kind !== kind ||
      incoming.incident !== recoveryDataset.incident ||
      incoming.revision !== recoveryDataset.revision
    )
      return false
    if (incoming.kind === 'dispatch')
      return incoming.evidence.captureDigest === frameExercise?.captureDigest
    if (incoming.kind === 'release') return Boolean(incoming.outbox?.length)
    if (incoming.kind === 'ingestion') return incoming.evidence.frames.length > 0
    if (incoming.kind === 'approvals') {
      return (
        incoming.approvals.length === recoveryDataset.registrations.length &&
        recoveryDataset.registrations.every(({ id, owner }) =>
          incoming.approvals.some(
            (approval) =>
              approval.registration === id &&
              approval.owner === owner &&
              recoveryDataset.receipts.some(
                (receipt) =>
                  receipt.id === approval.receipt &&
                  receipt.registration === id &&
                  receipt.owner === owner &&
                  receipt.verified &&
                  !receipt.diagnostic,
              ),
          ),
        )
      )
    }
    const appeals = recoveryDataset.appeals.filter(({ diagnostic }) => !diagnostic)
    return (
      incoming.records.length === appeals.length &&
      appeals.every(({ id }) => incoming.records.includes(id))
    )
  }

  function caseStepStatus(step: CaseStep): CaseStepStatus {
    const { host, label } = step
    switch (step.when) {
      case 'status':
        return {
          label,
          complete: (!step.guard.roles || state.host?.id === host) && allows(step.guard),
        }
      case 'dossier-candidate':
        if (parcelExercise) {
          return { label, complete: Boolean(state.dossier?.[host]?.placements) }
        }
        if (maskExercise) {
          const count = state.dossier?.[host]?.patches?.length ?? 0
          return {
            label,
            complete: count === maskExercise.annotations.length,
            detail: `${count} of ${maskExercise.annotations.length} body patches staged`,
          }
        }
        return { label, complete: Boolean(state.dossier?.[host]?.candidate) }
      case 'approval-receipts': {
        const expected =
          (!recoveryDataset?.kind &&
            recoveryDataset?.receipts.filter(
              ({ diagnostic, verified }) => verified && !diagnostic,
            )) ||
          []
        const retrieved = state.recovery?.[host]?.context.receipts
        const count = Array.isArray(retrieved)
          ? expected.filter(({ id }) => retrieved.includes(id)).length
          : 0
        return {
          label,
          complete: expected.length > 0 && count === expected.length,
          detail: `${count} of ${expected.length} receipts retrieved`,
        }
      }
    }
  }

  async function restoreWorkspace() {
    const before = state
    const host = before.host?.id
    if (
      (deliveryExercise || indexExercise) &&
      host &&
      availableOperations().some(
        ({ command }) => command === (deliveryExercise ? 'retry-delivery' : 'index-verify'),
      )
    ) {
      const staged = before.recovery?.[host]
      const filed = campaign.handoff(scenario.id)
      if (!staged && !filed) return
      const checked = await reviewRecovery(staged?.context, staged?.handoff, filed)
      if (state !== before || (!checked.ok && isTransient(checked.error.code))) return
      const context = checked.ok ? checked.value.context : {}
      const handoff =
        checked.ok &&
        checked.value.solved &&
        checked.value.handoff?.kind === scenario.objective.handoff
          ? checked.value.handoff
          : undefined
      const flags = before.flags.filter((flag) => !reportFlags.includes(flag))
      if (handoff) flags.push(...reportFlags)
      state = { ...before, flags, recovery: { ...before.recovery, [host]: { context, handoff } } }
      return
    }
    if (
      auditLayout &&
      host &&
      before.recovery?.[host] &&
      availableOperations().some(({ command }) => command === 'preview')
    ) {
      const checked = await engine.runRecovery({
        version: 1,
        dataset: recoveryDataset!,
        command: 'review-layout',
        args: [],
        context: before.recovery[host].context,
        prior: campaign.priorHandoff(scenario.id),
      })
      if (state !== before || (!checked.ok && isTransient(checked.error.code))) return
      const flags = before.flags.filter((flag) => !auditFlags.includes(flag))
      const context = checked.ok ? checked.value.context : {}
      if (checked.ok && checked.value.solved && context.auditLayout) flags.push('preview_ready')
      if (context.auditLayout?.dryRun) flags.push('plan_verified')
      state = { ...before, flags, recovery: { ...before.recovery, [host]: { context } } }
      return
    }
    if (
      queueExercise &&
      host &&
      availableOperations().some(({ command }) => command === 'resume')
    ) {
      const staged = before.recovery?.[host]
      const filed = campaign.handoff(scenario.id)
      if (!staged && !filed) return
      const checked = await reviewRecovery(staged?.context, staged?.handoff, filed)
      if (state !== before || (!checked.ok && isTransient(checked.error.code))) return
      const context = checked.ok ? checked.value.context : {}
      const handoff =
        checked.ok &&
        checked.value.solved &&
        sameAppealHandoff(checked.value.handoff, filed ?? staged?.handoff)
          ? checked.value.handoff
          : undefined
      const flags = before.flags.filter(
        (flag) => flag !== 'replay_verified' && !reportFlags.includes(flag),
      )
      if (context.queueResume) flags.push('replay_verified')
      if (handoff) flags.push(...reportFlags)
      state = { ...before, flags, recovery: { ...before.recovery, [host]: { context, handoff } } }
      return
    }
    if (noticeReplay && host && noticeScope()) {
      const filed = scenario.objective.reopenFiled ? campaign.handoff(scenario.id) : undefined
      const staged = before.recovery?.[host]
      const proof = filed ?? staged?.handoff
      if (proof?.kind !== 'notice') return
      const checked = await reviewRecovery(staged?.context, staged?.handoff, filed)
      if (state !== before || (!checked.ok && isTransient(checked.error.code))) return
      const handoff =
        checked.ok && checked.value.solved && sameNoticeHandoff(checked.value.handoff, proof)
          ? checked.value.handoff
          : undefined
      state = {
        ...before,
        flags: handoff ? [...new Set([...before.flags, ...reportFlags])] : before.flags,
        recovery: {
          ...before.recovery,
          [host]: { context: handoff && checked.ok ? checked.value.context : {}, handoff },
        },
      }
      return
    }
    if (
      recoveryReview &&
      !noticeReplay &&
      !queueExercise &&
      !deliveryExercise &&
      !indexExercise &&
      host &&
      before.recovery?.[host] &&
      availableOperations().some(
        ({ command }) => command === (brokerExercise ? 'bind-consents' : 'ingest'),
      )
    ) {
      const staged = before.recovery[host]
      const checked = await reviewRecovery(staged.context, staged.handoff)
      if (state !== before || (!checked.ok && isTransient(checked.error.code))) return
      const handoff =
        checked.ok &&
        checked.value.solved &&
        matchesReviewedHandoff(checked.value.handoff, staged.handoff)
          ? checked.value.handoff
          : undefined
      state = {
        ...before,
        flags: handoff ? [...new Set([...before.flags, ...reportFlags])] : before.flags,
        recovery: {
          ...before.recovery,
          [host]: { context: checked.ok ? checked.value.context : {}, handoff },
        },
      }
      return
    }
    const draft = host ? before.dossier?.[host] : undefined
    if (
      !host ||
      !dossierReportFlag ||
      !draft ||
      (!needleExercise &&
        !maskExercise &&
        !parcelExercise &&
        before.flags.includes(dossierReportFlag))
    )
      return
    let { candidate, patches, patchSelection, placements, placementPublication, receipt } = draft
    if (maskExercise || parcelExercise) {
      const checked = await engine.runDossier({
        version: 1,
        dataset: scenario.dossier!.dataset,
        exercise: maskExercise ?? parcelExercise,
        command: maskExercise ? 'review-patches' : 'review-layout',
        args: [],
        patches,
        patchSelection,
        placements,
        placementPublication,
        prior: campaign.priorDossier(scenario.id),
      })
      if (state !== before || (!checked.ok && isTransient(checked.error.code))) return
      const restored = checked.ok && checked.value.solved ? checked.value : undefined
      patches = restored?.patches
      patchSelection = restored?.patchSelection
      placements = restored?.placements
      placementPublication = restored?.placementPublication
      if (!patches?.length && !placements) receipt = undefined
    }
    if (needleExercise && candidate) {
      const checked = await engine.runDossier({
        version: 1,
        dataset: scenario.dossier!.dataset,
        exercise: needleExercise,
        command: 'search',
        args: candidate,
      })
      if (state !== before || (!checked.ok && isTransient(checked.error.code))) return
      candidate =
        checked.ok && checked.value.solved ? (checked.value.candidate ?? undefined) : undefined
      if (!candidate) receipt = undefined
    }
    const checked =
      receipt &&
      (candidate || patches || placements) &&
      (await engine.runDossier({
        ...dossierReview(scenario, receipt, campaign.priorDossier(scenario.id)),
        candidate,
        patches,
        patchSelection,
        placements,
        placementPublication,
      }))
    if (state !== before || (checked && !checked.ok && isTransient(checked.error.code))) return
    const verified =
      receipt && checked?.ok && checked.value.solved && sameReceipt(checked.value.handoff, receipt)
    state = {
      ...before,
      flags: verified ? [...new Set([...before.flags, dossierReportFlag])] : before.flags,
      dossier: {
        ...before.dossier,
        [host]: {
          ...draft,
          candidate,
          patches,
          patchSelection,
          placements,
          placementPublication,
          receipt: verified ? receipt : undefined,
        },
      },
    }
  }

  function matchesReviewedHandoff(checked?: Handoff, stored?: Handoff) {
    if (noticeReplay) return sameNoticeHandoff(checked, stored)
    if (queueExercise) return sameAppealHandoff(checked, stored)
    if (deliveryExercise) return checked?.kind === 'dispatch' && stored?.kind === 'dispatch'
    if (indexExercise) return checked?.kind === 'mirror' && stored?.kind === 'mirror'
    return frameExercise
      ? checked?.kind === 'ingestion' && stored?.kind === 'ingestion'
      : sameApprovalHandoff(checked, stored)
  }

  function noticeScope() {
    return noticeReplay &&
      state.host?.id === noticeReplay.scope.host &&
      state.identity.role === 'incident-reviewer' &&
      campaign.selectable(scenario.id)
      ? noticeReplay.scope
      : undefined
  }

  function reviewRecovery(context?: RecoveryContext, staged?: Handoff, committed?: Handoff) {
    const notice = committed ?? staged
    const orders =
      notice?.kind === 'notice'
        ? [notice.restoredCopy.headerOrder.join(','), notice.restoredCopy.envelopeOrder.join(',')]
        : []
    return engine.runRecovery({
      version: 1,
      dataset: recoveryDataset!,
      command: recoveryReview!,
      args: staged?.kind === 'approvals' ? staged.approvals.map(({ receipt }) => receipt) : orders,
      context: noticeReplay ? undefined : context,
      noticeScope: noticeScope(),
      prior: campaign.priorHandoff(scenario.id),
      staged:
        staged?.kind === 'ingestion' ||
        staged?.kind === 'appeals' ||
        staged?.kind === 'dispatch' ||
        staged?.kind === 'mirror'
          ? staged
          : undefined,
      committed,
    })
  }

  function hostLinks(): Link[] {
    return scenario.hosts
      .filter(
        ({ id, discover }) =>
          id !== state.host?.id && (!discover || state.flags.includes(discover)),
      )
      .map((host) => ({
        label: host.actionLabel ?? host.id,
        detail: host.name,
        tracking: { kind: 'host', key: hostKey(host) },
        action: { type: 'connect', host: host.id, scope: 'local' },
      }))
  }

  function otherDestinations(): Link[] {
    return destinationLinks(campaign.destinations().filter(({ id }) => id !== scenario.id))
  }

  function hosts(): Output[] {
    const links = hostLinks()
    const destinations = otherDestinations()
    if (!links.length && state.updatedLevels.includes(scenario.id))
      destinations.unshift(...destinationLinks([scenario]))
    const output: Output[] = [
      {
        kind: 'listing',
        title: 'Local host directory',
        links,
        empty: state.host
          ? 'No other reachable hosts in this case.'
          : 'No reachable hosts in this case.',
      },
    ]
    if (destinations.length)
      output.push({ kind: 'listing', title: 'Cases you can open', links: destinations })
    return output
  }

  function mailLink(id: string, includeId = false): Link {
    const message = campaign.message(id)!
    return {
      label: message.subject,
      detail: includeId ? id + ' · ' + message.from : message.from,
      tracking: { kind: 'mail', key: id },
      action: { type: 'mail', id, scope: 'local' },
    }
  }

  function newMailListing(ids: readonly string[]): Output {
    return { kind: 'listing', title: 'New mail', links: ids.map((id) => mailLink(id)) }
  }

  function welcomeMail(): Output[] {
    const unread = state.deliveredMail.filter((id) => !state.readMail.includes(id))
    const initial = scenario.inbox?.initial
    const briefing = initial?.length ? initial : campaign.handoffMail(scenario.id)
    const opening = unread.filter((id) => briefing.includes(id))
    if (opening.length) return [newMailListing(opening)]
    return unread.length ? [{ kind: 'mailNotice' }] : []
  }

  function inboxAction(id?: string): Response {
    if (!campaign.hasInbox) return error('No local inbox is configured.')
    if (id === undefined) {
      const links = state.deliveredMail.map((id) => mailLink(id, true))
      return { output: [{ kind: 'listing', title: 'Local inbox', empty: 'No messages.', links }] }
    }
    const message = campaign.message(id)
    if (!message) return error(`No such inbox message: ${id}`)
    if (!state.readMail.includes(id)) {
      campaign.markRead(id)
      syncInbox()
    }
    return { output: [{ kind: 'mail', messages: [message] }] }
  }

  function resourceChain(resource: Resource): Resource[] {
    const chain = [resource]
    for (let path = parentPath(resource.path); path !== '/'; path = parentPath(path)) {
      const parent = state.host?.resources.find((item) => item.path === path)
      if (parent) chain.unshift(parent)
    }
    return chain
  }

  function pathAction(resource: Resource): Extract<Action, { type: 'ls' | 'cat' }> {
    return resource.type === 'directory'
      ? { type: 'ls', path: resource.path }
      : { type: 'cat', path: resource.path }
  }

  function resourceLink(host: Host, resource: Resource, label: string): Link {
    return {
      label,
      detail: allows(resource.access) ? undefined : 'restricted',
      resourceType: resource.type,
      tracking:
        resource.type === 'directory'
          ? undefined
          : { kind: 'resource', key: resourceKey(host, resource) },
      action: { ...pathAction(resource), host: host.id },
    }
  }

  function directoryLinks(host: Host, path: string): Link[] {
    const childrenByPath = new Map<string, Resource[]>()
    for (const resource of host.resources) {
      if (!allows(resource.discover)) continue
      const parent = parentPath(resource.path)
      const siblings = childrenByPath.get(parent)
      if (siblings) siblings.push(resource)
      else childrenByPath.set(parent, [resource])
    }

    function linksFor(directory: string): Link[] {
      return (childrenByPath.get(directory) ?? []).map((resource) => {
        const isDirectory = resource.type === 'directory'
        const name = resource.path.slice(resource.path.lastIndexOf('/') + 1)
        const link = resourceLink(host, resource, name + (isDirectory ? '/' : ''))
        if (isDirectory && allows(resource.access)) {
          const children = linksFor(resource.path)
          if (children.length) link.children = children
        }
        return link
      })
    }

    return linksFor(path)
  }

  function destinationLinks(destinations: readonly Scenario[]): Link[] {
    return destinations.map(({ id, title, hosts, initialHost }) => {
      const host =
        hosts.find((candidate) => candidate.id === initialHost) ??
        hosts.find((candidate) => !candidate.discover)
      return {
        label: title,
        detail: [host?.id, campaign.completed(id) ? 'Complete' : undefined]
          .filter(Boolean)
          .join(' · '),
        tracking: host ? { kind: 'host', key: hostKey(host, id) } : undefined,
        action: { type: 'scenario', id, scope: 'local' },
      }
    })
  }

  function availableOperations() {
    if (noticeReplay && !noticeScope()) return []
    const released = campaign.handoff(scenario.id)?.kind === 'release'
    return [...(state.host?.operations ?? []), ...(state.host?.recovery ?? [])].filter(
      ({ command, access }) =>
        (!released || command === scenario.objective.action) &&
        allows(released && auditLayout ? { ...access, priorHandoff: undefined } : access),
    )
  }

  function commands(connected: boolean) {
    const available = new Set<string>(
      connected ? availableOperations().map(({ command }) => command) : [],
    )
    return commandRegistry
      .map(({ name }) => name)
      .filter((command) => {
        const local = scopedConsoleCommand(command)
        if (local) return connected && (local !== 'mail' || campaign.hasInbox)
        if (isConsoleCommand(command))
          return !connected && (command !== 'mail' || campaign.hasInbox)
        if (command === 'ls' || command === 'cat' || command === 'logout') return connected
        return !Object.hasOwn(operationArity, command) || available.has(command)
      })
  }

  function suggestions(): string[] {
    const consoleLinks = [
      ...destinationLinks(campaign.destinations()).map(({ action }) => action),
      ...hostLinks().map(({ action }) => action),
      ...state.deliveredMail.map((id) => mailLink(id).action),
    ].map((action) => actionCommand(action, Boolean(state.host))!)
    const paths = (state.host?.resources ?? [])
      .filter((item) => resourceChain(item).every(({ discover }) => allows(discover)))
      .map((resource) => actionCommand(pathAction(resource))!)
    return [...commands(Boolean(state.host)), ...consoleLinks, ...paths]
  }

  function apply(
    effects: Effect[],
    output: Output[],
    kind: 'message' | 'auth',
    action: Action['type'],
  ) {
    const before = state
    const newMail: string[] = []
    for (const effect of effects) {
      switch (effect.type) {
        case 'session':
          state = { ...state, identity: effect.identity }
          break
        case 'flag':
          if (!state.flags.includes(effect.flag))
            state = { ...state, flags: [...state.flags, effect.flag] }
          break
        case 'clearFlag':
          if (state.flags.includes(effect.flag))
            state = { ...state, flags: state.flags.filter((flag) => flag !== effect.flag) }
          break
        case 'message':
          output.push({ kind, text: effect.text })
          break
        case 'deliverMail':
          if (campaign.deliver(effect.message)) newMail.push(effect.message)
          break
        case 'resourceLink': {
          const host = state.host
          const resource = host?.resources.find(({ id }) => id === effect.resource)
          if (
            host &&
            resource &&
            resourceChain(resource).every(
              ({ discover, access }) => allows(discover) && allows(access),
            )
          )
            output.push({
              kind: 'listing',
              title: 'Now accessible',
              links: [resourceLink(host, resource, resource.path)],
            })
          break
        }
        case 'operationLink': {
          const binding = availableOperations().find(({ command }) => command === effect.command)
          if (binding) {
            const link: Link = { label: binding.actionLabel, action: { type: effect.command } }
            const previous = output.at(-1)
            if (previous?.kind === 'listing' && previous.title === 'Run an operation')
              previous.links.push(link)
            else output.push({ kind: 'listing', title: 'Run an operation', links: [link] })
          }
          break
        }
      }
    }
    if (state !== before && !campaign.completed(scenario.id)) {
      for (const effect of effects) {
        if (effect.type !== 'flag' && effect.type !== 'session') continue
        const milestone = effect.milestone
        if (!milestone || reached(effect, before) || !reached(effect, state)) continue
        const id = milestoneKey(milestone.id)
        if (campaign.recordMilestone(id))
          output.push({
            kind: 'milestone',
            text: milestone.text,
            progress: { ...milestone, id, scenario: scenario.id, scope: 'subobjective', action },
          })
      }
    }
    if (newMail.length) {
      syncInbox()
      output.push(newMailListing(newMail))
    }
  }

  function completeObjective(
    output: Output[],
    action: Action['type'],
    handoff?: Handoff,
    receipt?: DossierReceipt,
  ) {
    if (state.completed) {
      if (handoff) campaign.complete(scenario.id, handoff)
      return
    }
    const first = !campaign.completed(scenario.id)
    const { destinations, newMail } = campaign.complete(scenario.id, handoff, receipt)
    if (!campaign.completed(scenario.id)) return
    state = { ...state, completed: true }
    const text = scenario.objective.message
    output.push(
      first && scenario.objective.completionBand
        ? {
            kind: 'objective',
            text,
            progress: {
              id: scenario.id + '/complete',
              scenario: scenario.id,
              scope: 'scenario',
              title: scenario.title + ' · Complete',
              text,
              action,
            },
          }
        : { kind: 'objective', text },
    )
    if (newMail.length) {
      syncInbox()
      output.push(newMailListing(newMail))
    }
    if (destinations.length)
      output.push({
        kind: 'listing',
        title: destinations.length === 1 ? 'Next case' : 'New cases',
        links: destinationLinks(destinations),
      })
  }

  async function resourceAction(
    action: Extract<Action, { type: 'ls' | 'cat' }>,
  ): Promise<Response> {
    const host = state.host
    if (!host) return error('Connect to a host first.')
    const raw = action.path ?? '/'
    if (!raw) return error('Enter a resource path.')
    const absolute = raw.startsWith('/')
      ? raw
      : '/' + (raw === '.' ? '' : raw.replace(/^\.\//u, ''))
    const path =
      action.type === 'ls' && absolute.length > 2 ? absolute.replace(/\/$/u, '') : absolute
    const resource = host.resources.find((item) => item.path === path)
    const chain = resource ? resourceChain(resource) : []
    if ((path !== '/' && !resource) || chain.some(({ discover }) => !allows(discover)))
      return error(`No such resource: ${raw}`)
    const blocked = chain.find(({ access }) => !allows(access))
    if (blocked) return error(blocked.denied ?? `Permission denied: ${path}`)

    if (action.type === 'ls') {
      if (resource && resource.type !== 'directory') return error(`Expected a directory: ${path}`)
      return { output: [{ kind: 'listing', path, links: directoryLinks(host, path) }] }
    }

    if (!resource || resource.type === 'directory') return error(`Expected a file: ${path}`)
    const objective = scenario.objective.read === resource.id
    const committed = campaign.handoff(scenario.id)
    const staged = state.recovery?.[host.id]
    let handoff = committed ?? staged?.handoff
    if (objective && scenario.objective.handoff && handoff?.kind !== scenario.objective.handoff)
      return error(resource.denied ?? 'Run the verification operation to produce this report.')
    let recoveryRows: RecoveryRow[] | undefined
    if (objective && recoveryReview) {
      const before = state
      pending = before
      try {
        const checked = await (committed
          ? reviewRecovery(undefined, undefined, committed)
          : reviewRecovery(staged?.context, staged?.handoff))
        if (state !== before) return {}
        if (!checked.ok && isTransient(checked.error.code))
          return { ...error(checked.error.message), transient: true }
        if (
          !checked.ok ||
          !checked.value.solved ||
          !matchesReviewedHandoff(checked.value.handoff, handoff)
        )
          return error(
            noticeReplay
              ? 'The review copy does not match this incident, escrow record and retained run.'
              : frameExercise
                ? 'The ingestion report does not match the verified capture and its recorded frames.'
                : queueExercise
                  ? 'The handoff does not match the verified printer traversal and authentic intake appeals.'
                  : deliveryExercise
                    ? 'The report does not match both verified vault confirmations and the receiver capture.'
                    : indexExercise
                      ? 'The report does not match the verified archive indexes and their source records.'
                      : 'The authorization does not match the verified appeals and owner consents.',
          )
        handoff = checked.value.handoff
        if (frameExercise || deliveryExercise || indexExercise) recoveryRows = checked.value.rows
      } finally {
        if (pending === before) pending = undefined
      }
    }
    let dossierReport: Extract<Output, { kind: 'report' }> | undefined
    let receipt: DossierReceipt | undefined
    if (objective && scenario.objective.dossier && scenario.dossier) {
      const stored = campaign.dossierReceipt(scenario.id) ?? state.dossier?.[host.id]?.receipt
      if (!stored) return error(resource.denied ?? 'Verify the dossier before opening this report.')
      const before = state
      pending = before
      try {
        const checked = await engine.runDossier(
          dossierReview(scenario, stored, campaign.priorDossier(scenario.id)),
        )
        if (state !== before) return {}
        if (!checked.ok)
          return { ...error(checked.error.message), transient: isTransient(checked.error.code) }
        if (!sameReceipt(checked.value.handoff, stored))
          return error(
            'The stored review does not match this archive snapshot. Run verification again.',
          )
        receipt = checked.value.handoff!
        dossierReport = { kind: 'report', rows: checked.value.rows }
      } finally {
        if (pending === before) pending = undefined
      }
    }
    if (campaign.markResourceRead(resourceKey(host, resource)))
      state = { ...state, readResources: campaign.readResources }
    const output: Output[] = [
      resource.type === 'mail'
        ? { kind: 'mail', path, messages: resource.messages }
        : {
            kind: 'file',
            path,
            text: resource.text,
            inspectLines: resource.inspectLines,
            inspectNotation: resource.inspectNotation,
            ...(resource.format ? { format: resource.format } : {}),
          },
    ]
    apply(resource.onRead, output, 'message', action.type)
    if (objective) {
      if (scenario.objective.handoff && handoff && !noticeReplay)
        output.push({ kind: 'report', rows: recoveryRows ?? handoffRows(handoff) })
      if (dossierReport) output.push(dossierReport)
      completeObjective(output, action.type, handoff, receipt)
    }
    return { output }
  }

  async function dispatch(action: Action): Promise<Response> {
    if (action.type === 'reset') {
      campaign.clearReadStatus()
      state = start(false)
      pending = undefined
      if (noticeReplay || queueExercise || deliveryExercise || indexExercise)
        await restoreWorkspace()
      return { clear: true, output: welcome() }
    }
    if (action.type === 'resetCampaign') {
      pending = undefined
      const enter = campaign.reset()
      state = start(false)
      return { enter }
    }
    if (pending) return error('An action is in progress.')
    if (action.type === 'connect' && action.host === state.host?.id)
      return error(`Already connected to ${state.host.id}.`)
    if (
      state.host &&
      isConsoleCommand(action.type) &&
      (!('scope' in action) || action.scope !== 'local')
    )
      return error(
        `${action.type} runs on the local console. Use local ${commandDefinition(action.type)!.usage} from this session.`,
      )
    switch (action.type) {
      case 'help': {
        const connected = Boolean(state.host) && action.scope !== 'local'
        return { output: [{ kind: 'help', connected, commands: commands(connected) }] }
      }
      case 'campaign':
        return {
          output: [
            {
              kind: 'listing',
              title: campaign.finished ? 'Campaign complete' : 'Cases you can open',
              links: [
                ...destinationLinks(campaign.destinations()),
                { label: 'Reset campaign…', action: { type: 'resetCampaign' } },
              ],
            },
          ],
        }
      case 'scenario':
        if (!campaign.enter(action.id)) return error(`Unknown destination: ${action.id}`)
        state = { ...state, updatedLevels: campaign.updates }
        return { enter: action.id }
      case 'hosts':
        return { output: hosts() }
      case 'mail':
        return inboxAction(action.id)
      case 'connect': {
        const host = scenario.hosts.find(({ id }) => id === action.host)
        if (!host || (host.discover && !state.flags.includes(host.discover)))
          return error(`Unknown host in the local directory: ${action.host}`)
        campaign.visitHost(hostKey(host))
        campaign.acknowledgeUpdate(scenario.id)
        state = {
          ...state,
          host,
          identity: host.guest,
          visitedHosts: campaign.visitedHosts,
          updatedLevels: campaign.updates,
        }
        if (noticeReplay || queueExercise || auditLayout || deliveryExercise || indexExercise)
          await restoreWorkspace()
        return { output: [narrative(host.welcome)] }
      }
      case 'ls':
      case 'cat':
        if (action.host && action.host !== state.host?.id)
          return error(
            `This resource link belongs to ${action.host}. Open it from that host’s session.`,
          )
        return resourceAction(action)
      case 'whoami':
        return { output: [message(`${state.identity.user} · ${state.identity.role}`)] }
      case 'logout': {
        if (!state.host) return error('No remote session is open.')
        const host = state.host.id
        state = { ...state, host: undefined, identity: scenario.local }
        return { output: [message(`Disconnected from ${host}. Local console active.`), ...hosts()] }
      }
      case 'login':
      case 'route':
      case 'reconstruct':
      case 'reconcile':
      case 'collate':
      case 'replay':
      case 'queue-view':
      case 'resume':
      case 'recover':
      case 'route-trial':
      case 'restore-notice':
      case 'casing':
      case 'lookup':
      case 'fetch-consent':
      case 'bind-consents':
      case 'prepare':
      case 'preview':
      case 'verify':
      case 'commit':
      case 'resolve':
      case 'dispatch':
      case 'deliveries':
      case 'retry-delivery':
      case 'capture':
      case 'frame-check':
      case 'quarantine':
      case 'ingest':
      case 'identifier':
      case 'index-view':
      case 'index-put':
      case 'index-verify':
      case 'test-name':
      case 'file-scope':
      case 'refs':
      case 'trace-ref':
      case 'move-claim':
      case 'refresh-link':
      case 'file-directory':
      case 'search':
      case 'tokens':
      case 'select':
      case 'source':
      case 'map-span':
      case 'json-check':
      case 'redact':
      case 'patch':
      case 'surfaces':
      case 'audit':
      case 'targets':
      case 'probe-path':
      case 'assets':
      case 'extract':
      case 'layout':
      case 'place':
      case 'roundtrip':
      case 'mirror': {
        if (!state.host) return error('Connect to a host first.')
        const binding = availableOperations().find(({ command }) => command === action.type)
        if (!binding) return error(`${action.type} is unavailable with the current access.`)
        const single = action.type === 'login' || action.type === 'reconcile'
        const text =
          action.type === 'login'
            ? action.alias
            : action.type === 'reconcile'
              ? action.payload
              : undefined
        const submitted = single ? (text === undefined ? undefined : [text]) : action.payloads
        if (submitted === undefined && operationArity[action.type]) {
          return { compose: action.type }
        }
        const values = submitted === undefined ? [] : submitted
        if (
          !Array.isArray(values) ||
          values.length !== operationArity[action.type] ||
          Array.from(values).some((value) => typeof value !== 'string')
        )
          return error('Supply all arguments for this operation.')
        let index = 0
        const inputs = Object.fromEntries(
          binding.fields.map(({ input, fixed }) => [input, fixed ?? values[index++]]),
        )
        const before = state
        const hostId = before.host!.id
        const staged = state.recovery?.[hostId]
        const recovery = scenario.recovery
        const draft = state.dossier?.[hostId]
        const dossier = scenario.dossier
        pending = before
        try {
          const result =
            'program' in binding
              ? await engine.evaluate(binding.program, inputs)
              : isDossierCommand(binding.command)
                ? await engine.runDossier({
                    version: 1,
                    dataset: dossier!.dataset,
                    exercise: dossier!.exercise,
                    command: binding.command,
                    args: values,
                    candidate: draft?.candidate,
                    patches: draft?.patches,
                    patchSelection: draft?.patchSelection,
                    placements: draft?.placements,
                    placementPublication: draft?.placementPublication,
                    prior: campaign.priorDossier(scenario.id),
                  })
                : await engine.runRecovery({
                    version: 1,
                    dataset: recovery!.dataset,
                    command: binding.command,
                    args: values,
                    context: staged?.context,
                    noticeScope: noticeScope(),
                    prior: campaign.priorHandoff(scenario.id),
                    committed: campaign.handoff(scenario.id),
                    direct: campaign.direct(scenario.id),
                  })
          if (state !== before) return {}
          if (!result.ok) {
            const { error: issue } = result
            const arg = /^args\.(\d+)$/u.exec(issue.path ?? '')
            const field = arg
              ? binding.fields[Number(arg[1])]
              : binding.fields.find(({ input }) => issue.path === 'inputs.' + input)
            const response = error(
              issue.code === 'invalid_input' && issue.offset !== undefined
                ? (field?.label ?? 'Payload') +
                    ' contains an unpaired surrogate. ' +
                    (field?.kind === 'text' && !field.inspectors?.length
                      ? 'Replace the invalid value and try again.'
                      : 'Open Code points to find and remove it.')
                : `${field?.label ?? issue.code} · ${issue.message}`,
            )
            if (isTransient(issue.code)) response.transient = true
            return response
          }
          const output: Output[] = []
          const report = 'rows' in result.value ? result.value : undefined
          const transition = report?.transition
          let handoff: Handoff | undefined
          if (report?.rows.length) output.push({ kind: 'report', rows: report.rows })
          if (report && 'invalidates' in binding && transition !== 'unchanged') {
            const legacy = transition === undefined
            const isDossier = 'candidate' in report
            if (!legacy && report.solved) {
              const opensReport = binding.success.some(
                (effect) =>
                  effect.type === 'flag' && effect.flag === objectiveResource?.access?.flag,
              )
              const requiredHandoff =
                scenario.objective.action === action.type && action.type === 'commit'
                  ? 'release'
                  : opensReport
                    ? scenario.objective.handoff
                    : undefined
              if (
                (isDossier &&
                  opensReport &&
                  dossierStage &&
                  !validDossierReceipt(
                    report.handoff ?? undefined,
                    dossier!.snapshot,
                    dossierStage,
                  )) ||
                (requiredHandoff &&
                  (isDossier ||
                    !validHandoff(report.handoff) ||
                    report.handoff.kind !== requiredHandoff ||
                    report.handoff.incident !== recoveryDataset?.incident ||
                    report.handoff.revision !== recoveryDataset.revision ||
                    (auditLayout &&
                      report.handoff.kind === 'release' &&
                      (!report.handoff.outbox || !validPrintReceipt(report.handoff.print)))))
              )
                return error('The evaluator did not return valid evidence for this result.')
            }
            const filed = isDossier
              ? campaign.dossierReceipt(scenario.id)
              : campaign.handoff(scenario.id)
            const flags =
              legacy || transition === 'replace-and-invalidate'
                ? state.flags.filter(
                    (flag) =>
                      !binding.invalidates.includes(flag) ||
                      (legacy && isDossier && campaign.completed(scenario.id)) ||
                      (!legacy &&
                        Boolean(filed) &&
                        (flag === objectiveResource?.access?.flag ||
                          flag === objectiveResource?.discover?.flag)),
                  )
                : state.flags
            if (isDossier) {
              const keepReceipt = legacy
                ? isDossierCommand(binding.command) &&
                  !stagesDossierCandidate(binding.command) &&
                  binding.command !== dossierStages[dossierStage!]
                : transition === 'replace-workspace'
              state = {
                ...state,
                flags,
                dossier: {
                  ...state.dossier,
                  [hostId]: {
                    snapshot: dossier!.snapshot,
                    candidate: report.candidate ?? undefined,
                    patches: report.patches,
                    patchSelection: report.patchSelection,
                    placements: report.placements,
                    placementPublication: report.placementPublication,
                    receipt:
                      (legacy || report.solved ? report.handoff : undefined) ??
                      (keepReceipt ? draft?.receipt : undefined),
                  },
                },
              }
            } else {
              // Partial progress can replace context even though it cannot file a handoff.
              handoff = legacy || report.solved ? report.handoff : undefined
              state = {
                ...state,
                flags,
                recovery: {
                  ...state.recovery,
                  [hostId]: {
                    context: report.context,
                    handoff:
                      handoff ??
                      (transition === 'replace-and-invalidate' ? undefined : staged?.handoff),
                  },
                },
              }
            }
          }
          if (!result.value.solved) {
            const messages = new Map<string | undefined, string>()
            for (const { check, message, stage } of binding.rejected) {
              if (
                !messages.has(stage) &&
                result.value.checks.some(({ id, passed }) => id === check && !passed)
              )
                messages.set(stage, message)
            }
            output.unshift({
              kind: 'error',
              text: [...messages.values()].join('\n') || binding.failure,
            })
            return { output }
          }
          if (
            scenario.objective.action === action.type &&
            campaign.handoff(scenario.id)?.kind === 'release'
          ) {
            output.push(message('Transaction already applied.'))
            return { output }
          }
          if (transition === 'unchanged') return { output }
          const evidence = output.pop()
          apply(binding.success, output, action.type === 'login' ? 'auth' : 'message', action.type)
          if (evidence) {
            const milestone = output.findIndex(({ kind }) => kind === 'milestone')
            if (milestone > 0) output.unshift(...output.splice(milestone, 1))
            output.push(evidence)
          }
          if (scenario.objective.action === action.type)
            completeObjective(output, action.type, handoff)
          return { output }
        } finally {
          if (pending === before) pending = undefined
        }
      }
      case 'inspect': {
        if (action.character === undefined) return { compose: 'inspect' }
        const scalar = lookup(action.character)
        if (scalar === undefined)
          return error('Enter one Unicode scalar or a code point such as U+00E9.')
        const before = state
        pending = before
        try {
          const [details, normalization] = await Promise.all([
            engine.inspectScalar(scalar),
            Promise.all(
              forms.map(async (form) => ({ form, result: await engine.normalize(scalar, form) })),
            ),
          ])
          if (state !== before) return {}
          const response: Response = {
            output: [
              {
                kind: 'inspection',
                point: describe(scalar),
                category: scalarCategory(scalar),
                details,
                normalization,
              },
            ],
          }
          if (
            [details, ...normalization.map(({ result }) => result)].some(
              (result) => !result.ok && isTransient(result.error.code),
            )
          )
            response.transient = true
          return response
        } finally {
          if (pending === before) pending = undefined
        }
      }
      case 'copy':
      case 'insertCommand':
      case 'editPayload':
        if (unpairedSurrogate(action.text) !== undefined)
          return error('Expected valid Unicode text.')
        return { transfer: action }
      case 'clear':
        return { clear: true }
      case 'invalid':
        return error(action.message)
    }
  }

  return {
    snapshot(): RuntimeSnapshot {
      const dataset = scenario.recovery?.dataset
      return {
        host: state.host?.id,
        identity: state.identity,
        flags: state.flags,
        completed: state.completed,
        recovery: state.recovery,
        dossier: state.dossier,
        dataset: dataset && { incident: dataset.incident, revision: dataset.revision },
        priorBinding,
      }
    },
    restoreWorkspace,
    get state() {
      return state
    },
    get operations() {
      return availableOperations()
    },
    get caseProgress(): CaseProgress {
      const { progress, text } = scenario.objective
      const finished = state.completed || campaign.completed(scenario.id)
      const steps: CaseStepStatus[] = (progress?.steps ?? []).map((step) =>
        finished ? { label: step.label, complete: true } : caseStepStatus(step),
      )
      steps.push({ label: progress?.finish ?? text, complete: finished })
      return {
        steps,
        completed: steps.filter(({ complete }) => complete).length,
        nextIndex: steps.findIndex(({ complete }) => !complete),
      }
    },
    get hostStatus() {
      return state.host?.status.map(({ label, value, description, after }) => {
        const reached = after && allows(after)
        return { label, value: reached ? after.value : value, description, reached }
      })
    },
    get newHosts() {
      return [...hostLinks(), ...otherDestinations()].filter(
        (link) => linkStatus(link, state) === 'New',
      ).length
    },
    welcome,
    suggestions,
    dispatch,
  }
}
