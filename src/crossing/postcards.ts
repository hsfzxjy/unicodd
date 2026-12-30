import { chapters, stages, storyChapters } from './stages.ts'
import { hasLogbookCard } from './logbookCards.ts'
import type { Port } from './voyage.ts'
import { legacyStages, legacyVersions } from './legacyStages.ts'

export type PostcardKind = 'voyage' | 'challenge' | 'knowledge' | 'special'
export const specialCards = [
  {
    id: 'unlisted-berth',
    title: 'The unlisted berth',
    caption: 'A last entry in the ledger.',
    mark: 'I',
  },
  { id: 'fifth-sail', title: 'The fifth sail', caption: 'Four names. Five sails.', mark: 'II' },
  {
    id: 'night-signal',
    title: 'A light for Nell',
    caption: 'Some messages need no words.',
    mark: 'III',
  },
  {
    id: 'every-star',
    title: 'Beyond every star',
    caption: 'Not even the fog could hide a single light.',
    mark: 'IV',
  },
] as const
export type SpecialCardId = (typeof specialCards)[number]['id']
export const specialCard = (id: string) => specialCards.find((card) => card.id === id)
export type Postcard = {
  kind: PostcardKind
  id: string
  date?: string
  moves?: number
  optimal?: number
  unread?: true
}
export type SharedDestination =
  { kind: 'challenge' | 'knowledge'; index: number } | { kind: 'voyage' } | { kind: 'collection' }

const storageKey = 'unicodd.crossing.postcards.v1'
export const minimums: Record<string, number> = {
  'Borrowed Lamp': 23,
  'Narrow Passage': 29,
  'Double Lock': 43,
  'Measured Echo': 11,
  'Thin Channel': 12,
  'Choked Signal': 14,
  'Three Watches': 4,
  'Camera Blind': 5,
  'Crossed Flags': 5,
  'Broken Compass': 7,
  'Mixed Bearings': 7,
  'Two Windows': 7,
  'Last Impression': 5,
  'Thin Brass': 6,
  'Final Ink': 6,
  'One Free Berth': 13,
  'Dotted Mooring': 14,
  'The Bottleneck': 13,
  'Broken Pennant': 8,
  'Measure Twice': 11,
  'Flag Relay': 12,
  'Number Ledger': 7,
  'Dotted Ledger': 9,
  'The Last Register': 13,
}

export const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
export const postcardKey = (card: Postcard) => card.kind + ':' + card.id
export const stageForCard = (card: Postcard) => stages.find((s) => s.name === card.id)
export const chapterForCard = (card: Postcard) =>
  card.kind === 'voyage'
    ? chapters.find((c) => c.name === card.id)
    : chapters.find((c) => c.stops.some((s) => s.name === card.id))

export function cardTitle(card: Postcard) {
  if (card.kind === 'special') return specialCard(card.id)?.title ?? 'Sealed postcard'
  if (card.id === 'crossing') return 'Daybreak'
  if (card.id === 'all-stops') return 'Every light'
  const chapter = chapterForCard(card)
  return card.kind === 'voyage' && chapter?.expertOf ? chapter.expertOf + ' · Expert' : card.id
}

export function postcardOptimal(card: Postcard) {
  return card.optimal ?? minimums[card.id]
}

function valid(card: Postcard) {
  if (card.kind === 'special') return !!specialCard(card.id)
  if (card.kind === 'voyage')
    return (
      card.id === 'crossing' || card.id === 'all-stops' || chapters.some((c) => c.name === card.id)
    )
  if (card.kind === 'knowledge') return !!stageForCard(card) && hasLogbookCard(card.id)
  return (
    card.kind === 'challenge' &&
    Object.hasOwn(minimums, card.id) &&
    Number.isSafeInteger(card.moves) &&
    (card.optimal === undefined ||
      card.optimal === minimums[card.id] ||
      legacyVersions(card.id).some((version) => card.optimal === version.minimum)) &&
    card.moves! >= postcardOptimal(card) &&
    card.moves! <= 10000
  )
}

export function loadPostcards(): Postcard[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    if (!Array.isArray(data)) return []
    const cards: Postcard[] = []
    for (const item of data) {
      if (!item || typeof item.id !== 'string') continue
      if (item.kind === 'challenge' && item.optimal === undefined) {
        const previousMinimum = legacyStages[item.id]?.minimum
        if (previousMinimum !== undefined) item.optimal = previousMinimum
      }
      if (!valid(item)) continue
      collectCard(cards, {
        kind: item.kind,
        id: item.id,
        ...(typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date)
          ? { date: item.date }
          : {}),
        ...(item.kind === 'challenge'
          ? { moves: item.moves, ...(item.optimal !== undefined ? { optimal: item.optimal } : {}) }
          : {}),
        ...(item.unread === true ? { unread: true as const } : {}),
      })
    }
    return cards
  } catch {
    return []
  }
}

export function savePostcards(cards: Postcard[]) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(cards))
  } catch {
    // The collection remains available during this session.
  }
}

export function today() {
  const date = new Date()
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}

export function collectCard(cards: Postcard[], card: Postcard) {
  if (
    card.kind === 'challenge' &&
    legacyStages[card.id]?.minimum !== undefined &&
    card.optimal === undefined
  ) {
    card = { ...card, optimal: minimums[card.id] }
  }
  if (!valid(card)) return false
  const previous = cards.find((c) => postcardKey(c) === postcardKey(card))
  if (!previous) {
    cards.push(card)
    return true
  }
  if (
    card.kind === 'challenge' &&
    ((postcardOptimal(card) === postcardOptimal(previous) && card.moves! < previous.moves!) ||
      (postcardOptimal(card) === minimums[card.id] &&
        postcardOptimal(previous) !== minimums[card.id]))
  ) {
    previous.moves = card.moves
    if (card.optimal !== undefined) previous.optimal = card.optimal
    previous.date = card.date
    if (card.unread) previous.unread = true
    return true
  }
  return false
}

export function collectVoyage(
  cards: Postcard[],
  ports: Port[],
  logs: { proof?: unknown[]; legacyProof?: unknown[]; legacyMinimum?: number }[],
  date?: string,
) {
  let changed = false
  function add(card: Postcard) {
    changed = collectCard(cards, date ? { ...card, date, unread: true } : card) || changed
  }
  for (const port of ports) {
    for (const stage of port.completedStops) {
      if (hasLogbookCard(stage.name)) add({ kind: 'knowledge', id: stage.name })
      if (port.expertOf) {
        const log = logs[stages.indexOf(stage)]
        if (log?.proof) add({ kind: 'challenge', id: stage.name, moves: log.proof.length })
        else if (log?.legacyProof && legacyStages[stage.name]?.minimum !== undefined) {
          add({
            kind: 'challenge',
            id: stage.name,
            moves: log.legacyProof.length,
            optimal: log.legacyMinimum ?? legacyStages[stage.name].minimum,
          })
        }
      }
    }
    if (port.completed === port.stops.length) add({ kind: 'voyage', id: port.name })
  }
  const complete = (name: string) =>
    ports.some((p) => p.name === name && p.completed === p.stops.length)
  if (storyChapters.filter((c) => !c.requires).every((c) => complete(c.name)))
    add({ kind: 'voyage', id: 'crossing' })
  if (chapters.every((c) => complete(c.name))) add({ kind: 'voyage', id: 'all-stops' })
  return changed
}

export function shareURL(card: Postcard, base: string) {
  const url = new URL(base)
  if (!['http:', 'https:'].includes(url.protocol)) return ''
  url.search = ''
  url.hash = ''
  if (card.kind === 'special') url.hash = 'postcards'
  else if (card.kind === 'knowledge') url.hash = 'card=' + slug(card.id)
  else if (card.kind === 'challenge') url.hash = 'challenge=' + slug(card.id)
  else {
    const chapter = chapterForCard(card)
    url.hash = chapter ? 'challenge=' + slug(chapter.stops[0].name) : 'voyage'
  }
  return url.href
}

export function sharedDestination(hash: string): SharedDestination | undefined {
  if (hash === '#postcards') return { kind: 'collection' }
  if (hash === '#voyage') return { kind: 'voyage' }
  const match = /^#(challenge|card)=([a-z0-9-]+)$/.exec(hash)
  if (!match) return
  const index = stages.findIndex((s) => slug(s.name) === match[2])
  if (index < 0 || (match[1] === 'card' && !hasLogbookCard(stages[index].name))) return
  return { kind: match[1] === 'card' ? 'knowledge' : 'challenge', index }
}
