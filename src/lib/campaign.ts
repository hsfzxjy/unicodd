import { levelRevision, type MailMessage, type Scenario } from './scenario.ts'
import { validNoticeCopy, validPrintReceipt, type Handoff } from './recovery.ts'
import type { Engine } from '../types.ts'
import { dossierReview, sameReceipt, validDossierReceipt, type DossierReceipt } from './dossier.ts'
import type { LevelSave } from './workspace.ts'

export const campaignKey = 'unicodd.campaign.v2'

export interface CampaignProgress {
  completed: number
  total: number
}
type StorageAccess = Pick<Storage, 'getItem' | 'setItem'>

export interface CampaignSnapshot {
  version: 1
  current: string
  completed: string[]
  discovered?: string[]
  delivered: string[]
  read: string[]
  visitedHosts?: string[]
  readResources?: string[]
  milestones?: string[]
  handoffs?: Record<string, Handoff>
  dossierReceipts?: Record<string, DossierReceipt>
  priorHandoffs?: Record<string, Handoff>
  priorDossiers?: Record<string, DossierReceipt>
}

interface LevelProgress {
  revision: string
  discovered?: boolean
  update?: boolean
  completed?: boolean
  delivered?: string[]
  read?: string[]
  visitedHosts?: string[]
  readResources?: string[]
  milestones?: string[]
  handoff?: Handoff
  dossierReceipt?: DossierReceipt
  priorHandoff?: Handoff
  priorDossier?: DossierReceipt
  workspace?: LevelSave
}

interface Save {
  current: string
  levels: Record<string, LevelProgress>
  mailOrder: string[]
}

export function validHandoff(handoff: Handoff | undefined): handoff is Handoff {
  if (!handoff || handoff.version !== 1) return false
  const text = (value: unknown) => typeof value === 'string' && value.length > 0
  const approval = (value: unknown) =>
    value !== null &&
    typeof value === 'object' &&
    ['registration', 'owner', 'receipt'].every((key) =>
      text((value as Record<string, unknown>)[key]),
    )
  const identities = (value: Extract<Handoff, { kind: 'release' }>['identities']) =>
    Array.isArray(value) &&
    value.length === 2 &&
    value.every(
      (entry) => entry && text(entry.canonical) && text(entry.name) && approval(entry.approval),
    )
  const outbox = (value: Extract<Handoff, { kind: 'release' }>['outbox']) =>
    Array.isArray(value) &&
    value.length === 2 &&
    value.every(
      (receipt) =>
        receipt &&
        receipt.status === 'QUEUED' &&
        [
          'id',
          'registration',
          'owner',
          'archiveId',
          'payload',
          'digest',
          'endpoint',
          'path',
          'ackMarker',
          'ackDigest',
        ].every((key) => text(receipt[key as keyof typeof receipt])),
    )
  const bytes = (value: unknown) =>
    Array.isArray(value) &&
    value.length <= 4096 &&
    value.every((byte) => Number.isInteger(byte) && byte >= 0 && byte <= 255)
  const dispatch = (value: Extract<Handoff, { kind: 'dispatch' }>['evidence']) =>
    value?.release &&
    identities(value.release.identities) &&
    outbox(value.release.outbox) &&
    bytes(value.capture) &&
    text(value.captureDigest) &&
    Array.isArray(value.routes) &&
    value.routes.length === 2 &&
    value.routes.every(
      (route) =>
        route &&
        text(route.receipt) &&
        text(route.endpoint) &&
        text(route.host) &&
        text(route.path) &&
        route.status === 202,
    )
  const ingestion = (value: Extract<Handoff, { kind: 'ingestion' }>['evidence']) =>
    dispatch(value?.dispatch) &&
    Array.isArray(value.frames) &&
    value.frames.length <= 24 &&
    value.frames.every(
      (frame) =>
        frame &&
        Number.isInteger(frame.offset) &&
        bytes(frame.payload) &&
        text(frame.digest) &&
        ['accepted', 'heartbeat', 'quarantined'].includes(frame.disposition?.kind),
    )
  switch (handoff.kind) {
    case 'notice':
      return validNoticeCopy(handoff.restoredCopy)
    case 'appeals':
      return Array.isArray(handoff.records) && handoff.records.every(text)
    case 'approvals':
      return Array.isArray(handoff.approvals) && handoff.approvals.every(approval)
    case 'release':
      return (
        identities(handoff.identities) &&
        (handoff.outbox === undefined || outbox(handoff.outbox)) &&
        (handoff.print === undefined || validPrintReceipt(handoff.print))
      )
    case 'dispatch':
      return Boolean(dispatch(handoff.evidence))
    case 'ingestion':
      return Boolean(ingestion(handoff.evidence))
    case 'mirror':
      return (
        Boolean(ingestion(handoff.evidence?.ingestion)) &&
        Array.isArray(handoff.evidence.records) &&
        handoff.evidence.records.length <= 26 &&
        handoff.evidence.records.every(
          (record) =>
            record &&
            text(record.id) &&
            text(record.handle) &&
            text(record.displayLabel) &&
            text(record.owner),
        )
      )
    default:
      return false
  }
}

function decode(raw: string | null): Save | undefined {
  try {
    const save = JSON.parse(raw ?? 'null') as Partial<Save> | null
    if (
      save &&
      typeof save.current === 'string' &&
      save.levels &&
      typeof save.levels === 'object' &&
      !Array.isArray(save.levels)
    )
      return save as Save
  } catch {
    // Invalid saves start a fresh campaign.
  }
}

export type DirectEntry = string | { debug: true; initial?: string }

export function createCampaign(
  scenarios: readonly Scenario[],
  storage?: StorageAccess,
  direct?: DirectEntry,
  replay?: CampaignSnapshot,
) {
  const available = scenarios.filter((item) => item.available)
  const byId = new Map(available.map((item) => [item.id, item]))
  const debugging = typeof direct === 'object' && direct.debug
  const initial = typeof direct === 'object' ? direct.initial : direct
  const inbox = new Map(
    available.flatMap((item) => item.inbox?.messages ?? []).map((item) => [item.id, item]),
  )
  const discovered = new Set<string>()
  const completed = new Set<string>()
  const delivered = new Set<string>()
  const read = new Set<string>()
  const visitedHosts = new Set<string>()
  const readResources = new Set<string>()
  const milestones = new Set<string>()
  const handoffs = new Map<string, Handoff>()
  const dossierReceipts = new Map<string, DossierReceipt>()
  const priorHandoffs = new Map<string, Handoff>()
  const priorDossiers = new Map<string, DossierReceipt>()
  const updates = new Set<string>()
  const revisions = new Map(storage ? available.map((item) => [item.id, levelRevision(item)]) : [])
  const levels = new Map<string, LevelSave>()
  const inactiveLevels = new Map<string, LevelProgress>()
  let current = ''
  let restoring = true

  function isDirect(id: string) {
    return byId.has(id) && (debugging || initial === id)
  }

  function selectable(id: string) {
    return discovered.has(id) || isDirect(id)
  }

  function start() {
    discovered.clear()
    completed.clear()
    delivered.clear()
    read.clear()
    visitedHosts.clear()
    readResources.clear()
    milestones.clear()
    handoffs.clear()
    dossierReceipts.clear()
    priorHandoffs.clear()
    priorDossiers.clear()
    updates.clear()
    levels.clear()
    inactiveLevels.clear()
    for (const scenario of available) {
      if (scenario.initiallyDiscovered) discovered.add(scenario.id)
    }
    current = available.find(({ id }) => discovered.has(id))?.id ?? ''
  }

  function snapshot(): CampaignSnapshot {
    return {
      version: 1,
      current,
      completed: [...completed],
      discovered: [...discovered],
      delivered: [...delivered],
      read: [...read],
      visitedHosts: [...visitedHosts],
      readResources: [...readResources],
      ...(milestones.size ? { milestones: [...milestones] } : {}),
      handoffs: Object.fromEntries(handoffs),
      ...(dossierReceipts.size ? { dossierReceipts: Object.fromEntries(dossierReceipts) } : {}),
      ...(priorHandoffs.size ? { priorHandoffs: Object.fromEntries(priorHandoffs) } : {}),
      ...(priorDossiers.size ? { priorDossiers: Object.fromEntries(priorDossiers) } : {}),
    }
  }

  function persist() {
    if (restoring || !storage) return
    const records: Record<string, LevelProgress> = Object.assign(
      Object.create(null),
      Object.fromEntries(inactiveLevels),
    )
    for (const scenario of available) {
      const { id } = scenario
      if (!discovered.has(id) && !isDirect(id)) continue
      const owns = (key: string) => key.startsWith(id + '/')
      const messages = scenario.inbox?.messages.map((message) => message.id) ?? []
      const deliveredHere = [...delivered].filter((key) => messages.includes(key))
      records[id] = {
        revision: revisions.get(id)!,
        discovered: true,
        update: updates.has(id) || undefined,
        completed: completed.has(id) || undefined,
        delivered: deliveredHere,
        read: [...read].filter((key) => messages.includes(key)),
        visitedHosts: [...visitedHosts].filter(owns),
        readResources: [...readResources].filter(owns),
        milestones: [...milestones].filter(owns),
        handoff: handoffs.get(id),
        dossierReceipt: dossierReceipts.get(id),
        priorHandoff: priorHandoffs.get(id),
        priorDossier: priorDossiers.get(id),
        workspace: levels.get(id),
      }
    }
    try {
      storage.setItem(
        campaignKey,
        JSON.stringify({ current, levels: records, mailOrder: [...delivered] } satisfies Save),
      )
    } catch {
      // The active campaign can continue when storage is unavailable.
    }
  }

  function priorHandoff(id: string): Handoff | undefined {
    const prior = byId.get(id)?.recovery?.prior
    return prior ? (priorHandoffs.get(id) ?? handoffs.get(prior)) : undefined
  }

  function priorDossier(id: string): DossierReceipt | undefined {
    const prior = byId.get(id)?.dossier?.prior
    return prior ? (priorDossiers.get(id) ?? dossierReceipts.get(prior)) : undefined
  }

  function deliver(id: string) {
    if (!inbox.has(id) || delivered.has(id)) return false
    delivered.add(id)
    return true
  }

  function track(keys: Set<string>, key: string) {
    if (keys.has(key)) return false
    keys.add(key)
    persist()
    return true
  }

  function complete(id: string, handoff?: Handoff, receipt?: DossierReceipt) {
    const scenario = byId.get(id)
    const dataset = scenario?.recovery?.dataset
    const destinations: Scenario[] = []
    const newMail: string[] = []
    if (
      (scenario?.objective.handoff && handoff?.kind !== scenario.objective.handoff) ||
      (scenario?.objective.action === 'commit' && handoff?.kind !== 'release') ||
      (!dataset?.kind &&
        dataset?.exercise?.kind === 'audit-layout' &&
        (!validHandoff(handoff) ||
          handoff.kind !== 'release' ||
          !handoff.outbox ||
          !validPrintReceipt(handoff.print)))
    )
      return { destinations, newMail }
    if (
      scenario?.objective.dossier &&
      (!validDossierReceipt(
        receipt,
        scenario.dossier!.snapshot,
        scenario.objective.dossier,
        scenario.dossier?.exercise?.kind === 'needle-rule' ? 2 : priorDossier(id)?.version,
      ) ||
        (scenario.dossier?.exercise?.kind === 'mask-patches' && !receipt?.publication?.patches) ||
        (scenario.dossier?.exercise?.kind === 'parcel-layout' && !receipt?.bundle?.placements) ||
        (scenario.dossier?.prior && !priorDossier(id)))
    )
      return { destinations, newMail }
    if (scenario && !completed.has(id)) {
      completed.add(id)
      if (handoff) handoffs.set(id, handoff)
      if (receipt) dossierReceipts.set(id, receipt)
      for (const destination of available) {
        if (handoff && destination.recovery?.prior === id && !priorHandoffs.has(destination.id))
          priorHandoffs.set(destination.id, handoff)
        if (receipt && destination.dossier?.prior === id && !priorDossiers.has(destination.id))
          priorDossiers.set(destination.id, receipt)
      }
      for (const effect of scenario.objective.onComplete) {
        if (effect.type === 'deliverMail') {
          if (!(restoring && effect.liveOnly) && deliver(effect.message))
            newMail.push(effect.message)
        } else {
          const destination = byId.get(effect.scenario)
          if (destination && !discovered.has(destination.id)) {
            discovered.add(destination.id)
            destinations.push(destination)
          }
        }
      }
      persist()
    } else if (scenario && handoff && !handoffs.has(id)) {
      handoffs.set(id, handoff)
      persist()
    }
    return { destinations, newMail }
  }

  function enter(id: string, acknowledge = true) {
    if (!selectable(id)) return false
    current = id
    if (acknowledge) updates.delete(id)
    for (const message of byId.get(id)?.inbox?.initial ?? []) deliver(message)
    persist()
    return true
  }

  function invalidate(scenario: Scenario) {
    const { id } = scenario
    completed.delete(id)
    handoffs.delete(id)
    dossierReceipts.delete(id)
    priorHandoffs.delete(id)
    priorDossiers.delete(id)
    levels.delete(id)
    for (const message of scenario.inbox?.messages ?? []) {
      delivered.delete(message.id)
      read.delete(message.id)
    }
    for (const keys of [visitedHosts, readResources, milestones])
      for (const key of keys) if (key.startsWith(id + '/')) keys.delete(key)
    updates.add(id)
  }

  async function verifyReceipts(engine: Engine) {
    for (const scenario of available) {
      const dataset = scenario.recovery?.dataset
      const committed = handoffs.get(scenario.id)
      if (
        committed?.kind === 'release' &&
        dataset &&
        !dataset.kind &&
        dataset.exercise?.kind === 'audit-layout'
      ) {
        const result = await engine.runRecovery({
          version: 1,
          dataset,
          command: 'commit',
          args: [],
          committed,
        })
        if (!result.ok && ['engine_unavailable', 'evaluation_failure'].includes(result.error.code))
          throw new Error(result.error.message)
        if (!result.ok || !result.value.solved) invalidate(scenario)
      }
      const receipt = dossierReceipts.get(scenario.id)
      if (!receipt) continue
      const result = await engine.runDossier(
        dossierReview(scenario, receipt, priorDossier(scenario.id)),
      )
      if (!result.ok && ['engine_unavailable', 'evaluation_failure'].includes(result.error.code))
        throw new Error(result.error.message)
      if (!result.ok || !sameReceipt(result.value.handoff, receipt)) invalidate(scenario)
    }
    enter(current, false)
  }

  function restore(saved: CampaignSnapshot) {
    const savedCompleted = new Set(saved.completed)
    for (const id of saved.discovered ?? []) if (byId.has(id)) discovered.add(id)
    for (const [id, handoff] of Object.entries(saved.priorHandoffs ?? {})) {
      const dataset = byId.get(id)?.recovery?.dataset
      if (
        validHandoff(handoff) &&
        dataset?.incident === handoff.incident &&
        dataset.revision === handoff.revision
      )
        priorHandoffs.set(id, handoff)
    }
    for (const [id, receipt] of Object.entries(saved.priorDossiers ?? {})) {
      const scenario = byId.get(id)
      const prior = scenario?.dossier?.prior && byId.get(scenario.dossier.prior)
      if (
        prior &&
        prior.objective.dossier &&
        validDossierReceipt(receipt, prior.dossier!.snapshot, prior.objective.dossier)
      )
        priorDossiers.set(id, receipt)
    }
    for (const id of saved.delivered) deliver(id)
    for (const scenario of available) {
      const { id, recovery } = scenario
      if (!selectable(id) || !savedCompleted.has(id)) continue
      const handoff = saved.handoffs?.[id]
      complete(
        id,
        validHandoff(handoff) &&
          recovery?.dataset.incident === handoff.incident &&
          recovery.dataset.revision === handoff.revision
          ? handoff
          : undefined,
        saved.dossierReceipts?.[id],
      )
    }
    for (const id of saved.read) if (delivered.has(id)) read.add(id)
    for (const [values, keys] of [
      [saved.visitedHosts, visitedHosts],
      [saved.readResources, readResources],
      [saved.milestones, milestones],
    ] as const)
      if (Array.isArray(values))
        for (const value of values) if (typeof value === 'string') keys.add(value)
    if (selectable(saved.current)) current = saved.current
  }

  start()
  if (replay) restore(replay)
  else if (storage) {
    let saved
    try {
      saved = decode(storage.getItem(campaignKey))
    } catch {
      // Browser storage may be blocked.
    }
    if (saved) {
      for (const [id, item] of Object.entries(saved.levels))
        if (!byId.has(id) && typeof item?.revision === 'string') inactiveLevels.set(id, item)
      const progress: CampaignSnapshot = {
        version: 1,
        current: saved.current,
        discovered: [],
        completed: [],
        delivered: [],
        read: [],
        visitedHosts: [],
        readResources: [],
        milestones: [],
        handoffs: Object.create(null),
        dossierReceipts: Object.create(null),
        priorHandoffs: Object.create(null),
        priorDossiers: Object.create(null),
      }
      for (const { id } of available) {
        const item = saved.levels[id]
        if (typeof item?.revision !== 'string') continue
        if (item.discovered === true) progress.discovered!.push(id)
        if (item.revision !== revisions.get(id)) {
          // A discovered case has earned a destination, but may never have been played.
          if (item.workspace || item.completed || item.update) updates.add(id)
          continue
        }
        if (item.update === true) updates.add(id)
        if (item.completed === true) progress.completed.push(id)
        if (item.workspace?.runtime) levels.set(id, item.workspace)
        if (item.handoff) progress.handoffs![id] = item.handoff
        if (item.dossierReceipt) progress.dossierReceipts![id] = item.dossierReceipt
        if (item.priorHandoff) progress.priorHandoffs![id] = item.priorHandoff
        if (item.priorDossier) progress.priorDossiers![id] = item.priorDossier
        for (const key of [
          'delivered',
          'read',
          'visitedHosts',
          'readResources',
          'milestones',
        ] as const)
          if (Array.isArray(item[key])) progress[key]!.push(...item[key])
      }
      if (Array.isArray(saved.mailOrder)) {
        const remaining = new Set(progress.delivered)
        progress.delivered = [...saved.mailOrder.filter((id) => remaining.delete(id)), ...remaining]
      }
      restore(progress)
    }
  }
  enter(!replay && initial && selectable(initial) ? initial : current, false)
  restoring = false
  persist()

  return {
    get current() {
      return current
    },
    get progress(): CampaignProgress {
      return { completed: completed.size, total: available.length }
    },
    get finished() {
      return available.length > 0 && available.every(({ id }) => completed.has(id))
    },
    get hasInbox() {
      return inbox.size > 0
    },
    get delivered() {
      return [...delivered]
    },
    get read() {
      return [...read]
    },
    get visitedHosts() {
      return [...visitedHosts]
    },
    get readResources() {
      return [...readResources]
    },
    message(id: string): MailMessage | undefined {
      return delivered.has(id) ? inbox.get(id) : undefined
    },
    handoffMail(destination: string): string[] {
      return available.flatMap(({ id, objective }) => {
        if (
          !completed.has(id) ||
          !objective.onComplete.some(
            (effect) => effect.type === 'discover' && effect.scenario === destination,
          )
        )
          return []
        return objective.onComplete.flatMap((effect) =>
          effect.type === 'deliverMail' ? [effect.message] : [],
        )
      })
    },
    markRead(id: string) {
      if (delivered.has(id)) track(read, id)
    },
    clearReadStatus() {
      read.clear()
      readResources.clear()
      persist()
    },
    visitHost: (key: string) => track(visitedHosts, key),
    markResourceRead: (key: string) => track(readResources, key),
    recordMilestone: (key: string) => track(milestones, key),
    deliver(id: string) {
      const added = deliver(id)
      if (added) persist()
      return added
    },
    selectable,
    direct: isDirect,
    handoff: (id: string) => handoffs.get(id),
    dossierReceipt: (id: string) => dossierReceipts.get(id),
    priorHandoff,
    priorDossier,
    get updates() {
      return [...updates]
    },
    acknowledgeUpdate(id: string) {
      if (updates.delete(id)) persist()
    },
    verifyReceipts,
    completed: (id: string) => completed.has(id),
    destinations: () => available.filter(({ id }) => selectable(id)),
    enter,
    complete,
    snapshot,
    level: (id: string) => levels.get(id),
    saveLevel(id: string, level: LevelSave) {
      levels.set(id, level)
      persist()
    },
    reset() {
      start()
      enter(current)
      persist()
      return current
    },
  }
}
