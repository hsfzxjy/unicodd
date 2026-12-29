import type { Board, Stage } from './rules.ts'
import { stamp, type Die } from './print.ts'

const languages = {
  en: 'English',
  sv: 'Swedish',
  de: 'German',
  tr: 'Turkish',
}

type Language = keyof typeof languages
export type Pier = {
  locale: Language | 'arrival'
  numeric?: boolean
  capacity: number
  start: string[]
  goal: string[]
}
export type FleetSpec = { piers: Pier[]; press?: true; stamps?: Die[] }
export const stampOffset = 10

export function fleetStamps(spec: FleetSpec): Die[] {
  return spec.press ? ['press'] : (spec.stamps ?? [])
}

export function stampAction(spec: FleetSpec, die: number, pier: number) {
  return stampOffset + die * spec.piers.length + pier
}

export const fleetRules = [
  'Match the gold flags, in order. A dash means an empty pier.',
  'Move the first boat on the left to any pier with room.',
  'Each pier sorts arrivals by its own order. A new boat goes behind any ties.',
  'Overflow keeps arrival order. Number piers read each run of digits as a number.',
]

// Each pier occupies one entry in the voyage history. Keep multi-character
// names such as 02 distinct from two adjacent boats named 0 and 2.
const separator = '\u001f'
export function unpack(row: string): string[] {
  return row ? row.split(separator) : []
}
function pack(row: string[]): string {
  return row.join(separator)
}

const collators = new Map<string, Intl.Collator>()
function compare(pier: Pier) {
  if (pier.locale === 'arrival') return () => 0
  const key = pier.locale + (pier.numeric ? '-numbers' : '')
  let collator = collators.get(key)
  if (!collator) {
    collator = new Intl.Collator(pier.locale, {
      usage: 'sort',
      sensitivity: 'base',
      numeric: !!pier.numeric,
    })
    collators.set(key, collator)
  }
  return collator.compare
}

export function pierName(pier: Pier): string {
  if (pier.locale === 'arrival') return 'Overflow'
  return languages[pier.locale] + (pier.numeric ? ' · Numbers' : '')
}

export function order(spec: FleetSpec, pier: Pier, board?: Board) {
  const sort = compare(pier)
  const boats = (board ? board.flatMap(unpack) : spec.piers.flatMap((p) => p.start)).sort(sort)
  return boats.map((boat, index) => ({
    boat,
    sign: index === 0 ? '' : sort(boats[index - 1], boat) === 0 ? '=' : '<',
  }))
}

export function fleetInitial(spec: FleetSpec): Board {
  return spec.piers.map((pier) => pack(pier.start))
}

export function fleetMove(
  spec: FleetSpec,
  board: Board,
  from: number,
  to: number,
): { board: Board; piece: string } | { error: string } {
  if (Number.isInteger(from) && from >= stampOffset && Number.isInteger(to)) {
    const index = (from - stampOffset) % spec.piers.length
    const die = fleetStamps(spec)[Math.floor((from - stampOffset) / spec.piers.length)]
    const pier = spec.piers[index]
    const boats = unpack(board[index] ?? '')
    const name = boats[to]
    if (!pier || !name || !die) return { error: 'Choose a boat to stamp.' }
    const piece = stamp(die, name)
    if (piece === name) return { error: 'This name stays the same.' }
    if (board.some((row) => unpack(row).includes(piece)))
      return { error: 'That name is already in use.' }
    boats[to] = piece
    const next = board.slice()
    next[index] = pack(boats.sort(compare(pier)))
    return { board: next, piece }
  }
  if (!Number.isInteger(from) || !Number.isInteger(to) || !spec.piers[from] || !spec.piers[to]) {
    return { error: 'Choose a pier.' }
  }
  if (from === to) return { error: 'Choose a different pier.' }
  const source = unpack(board[from])
  if (!source.length) return { error: 'This pier is empty.' }
  const destination = unpack(board[to])
  const pier = spec.piers[to]
  if (destination.length >= pier.capacity) return { error: 'This pier is full.' }
  const piece = source.shift()!
  const sort = compare(pier)
  const ahead = destination.findIndex((boat) => sort(piece, boat) < 0)
  destination.splice(ahead < 0 ? destination.length : ahead, 0, piece)
  const next = board.slice()
  next[from] = pack(source)
  next[to] = pack(destination)
  return { board: next, piece }
}

export function fleetSolved(spec: FleetSpec, board: Board): boolean {
  return board.length === spec.piers.length && spec.piers.every((p, i) => board[i] === pack(p.goal))
}

export function validateFleet(spec: FleetSpec): void {
  if (spec.piers.length < 2 || spec.piers.length > 3)
    throw new Error('Expected two or three piers.')
  const starts: string[] = []
  const goals: string[] = []
  for (const pier of spec.piers) {
    if (pier.locale !== 'arrival' && !Object.hasOwn(languages, pier.locale)) {
      throw new Error('Unknown pier language.')
    }
    if (pier.locale === 'arrival' && pier.numeric) throw new Error('Overflow uses arrival order.')
    if (!Number.isInteger(pier.capacity) || pier.capacity < 1 || pier.capacity > 6) {
      throw new Error('Invalid pier capacity.')
    }
    const sort = compare(pier)
    for (const [row, inventory] of [
      [pier.start, starts],
      [pier.goal, goals],
    ] as const) {
      if (row.length > pier.capacity) throw new Error('Too many boats at the pier.')
      for (const [i, boat] of row.entries()) {
        if (typeof boat !== 'string' || !boat || /[\s\p{C}]/u.test(boat) || [...boat].length > 3) {
          throw new Error('Invalid boat name.')
        }
        if (i > 0 && sort(row[i - 1], boat) > 0) throw new Error('Boats out of order.')
        inventory.push(boat)
      }
    }
  }
  const dies = fleetStamps(spec)
  if (
    (spec.press && spec.stamps) ||
    dies.some((die) => !['press', 'lower', 'turkish'].includes(die))
  ) {
    throw new Error('Invalid harbour stamp.')
  }
  const finalNames = starts.slice()
  for (const die of dies) {
    const changed = finalNames.map((name) => stamp(die, name))
    if (changed.filter((name, i) => name !== finalNames[i]).length !== 1) {
      throw new Error('Each stamp needs one changeable name.')
    }
    finalNames.splice(0, finalNames.length, ...changed)
  }
  if (
    !starts.length ||
    new Set(starts).size !== starts.length ||
    new Set(finalNames).size !== finalNames.length ||
    pack(finalNames.sort()) !== pack(goals.sort())
  ) {
    throw new Error('The same distinct boats must appear at the start and finish.')
  }
  if (fleetSolved(spec, fleetInitial(spec))) throw new Error('The fleet is already in place.')
}

export function pier(
  locale: Pier['locale'],
  capacity: number,
  start: string,
  goal: string,
  numeric = false,
): Pier {
  return {
    locale,
    capacity,
    start: start ? start.split(' ') : [],
    goal: goal ? goal.split(' ') : [],
    numeric,
  }
}

export const fleetStages: Stage[] = [
  {
    name: 'Last in line',
    radio: 'That fellow with the folding chair just waved a whole boat in behind us.',
    reply: 'There’s another one. I can barely see her through the fog.',
    instruction: 'Send the leftmost boat to another pier. Match the gold flags.',
    fact: 'At primary collation strength in this game, English treats A and Å as tied, while Swedish sorts Å after Z.',
    docks: [],
    routes: [],
    fleet: { piers: [pier('en', 3, 'Å Z', 'A'), pier('sv', 3, 'A', 'Z Å')] },
  },
  {
    name: 'Dead heat',
    radio: 'Two skippers are arguing over who got to the pier first.',
    reply: 'I heard the little one come in before either of them.',
    instruction: 'Boats that tie stay in arrival order.',
    fact: 'A, Å and Ä tie here in English. Swedish gives each its own place.',
    docks: [],
    routes: [],
    fleet: { piers: [pier('en', 3, 'Ä A Å', 'Å A Z'), pier('sv', 3, 'Z', 'Ä')] },
  },
  {
    name: 'West pier',
    radio: 'There’s a gap at the west pier. Mind the old steps at low tide.',
    reply: 'That’s the last of the fishing boats. Where did they all come from?',
    instruction: 'Overflow keeps boats in the order they arrive.',
    fact: 'Swedish ends its alphabet with Å, Ä, Ö. In German, Ä sorts with A here.',
    docks: [],
    routes: [],
    fleet: {
      piers: [
        pier('sv', 3, 'Z Å Ä', 'Å Ö'),
        pier('de', 3, 'A Ö', 'A Z'),
        pier('arrival', 1, '', 'Ä'),
      ],
    },
  },
  {
    name: 'Twins on deck',
    radio: 'There’s a queue on the stairs. He’s brought half the island.',
    reply: 'Now he’s lending out his chair. He can’t sit still for a minute.',
    fact: 'Turkish base-sensitivity collation pairs I with ı, and İ with i; the dotless and dotted pairs remain distinct.',
    docks: [],
    routes: [],
    fleet: { piers: [pier('tr', 3, 'I ı', 'I İ'), pier('en', 3, 'i İ', 'i ı')] },
  },
  {
    name: 'Hull numbers',
    radio: 'That’s UNICODD’s old bell. Dad used to ring it himself.',
    reply: 'They’ve hauled it up from the engine room. I thought it went for scrap.',
    instruction: 'One pier reads the hull numbers digit by digit. The other counts.',
    fact: 'Text sorting puts 10 before 2. Numeric sorting puts 2 before 10 and treats 02 and 2 as tied.',
    docks: [],
    routes: [],
    fleet: { piers: [pier('en', 3, '10 11 2', '10 2'), pier('en', 3, '02', '02 11', true)] },
  },
  {
    name: 'Double booking',
    radio: 'They’re taking the bell apart again. Somebody wants the rope.',
    reply: 'Oh. They’re stringing something up between the masts.',
    fact: 'When leading letters tie at the English number pier, the numeric suffix determines the order. Å2 and A02 still tie.',
    docks: [],
    routes: [],
    fleet: {
      piers: [
        pier('en', 3, 'Å2 A02 Ä10', 'A02 Z3', true),
        pier('sv', 3, 'A10 Z3', 'A10 Ä10', true),
        pier('arrival', 1, '', 'Å2'),
      ],
    },
  },
  {
    name: 'A new number',
    radio: 'Lev’s found a spare stamp. He’s leaning over the rail with it.',
    reply: 'He’s got it. Ten’s moved up the queue.',
    instruction: 'Tap the stamp, then a boat. Watch where the new name lands.',
    fact: 'NFKC changes the circled ⑩ into 10, so the number pier can compare it as a decimal digit run.',
    docks: [],
    routes: [],
    fleet: {
      press: true,
      piers: [
        pier('en', 3, '2 8 ⑩', '10 010 12', true),
        pier('en', 3, '11 12', '11 8'),
        pier('arrival', 2, '010', '2'),
      ],
    },
  },
  {
    name: 'Home lights',
    radio: 'They’ve all brought torches. Can you see what they’re spelling?',
    reply: 'OUR GIRLS. Oh, hell. Now I can’t see to tie up.',
    fact: 'Å2 and A02 tie at the English number pier, but Swedish sorts A before Å even when their numbers match.',
    docks: [],
    routes: [],
    fleet: {
      piers: [
        pier('sv', 4, 'A02 Z3 Å2', 'Ä2 Ä10', true),
        pier('en', 3, 'Ä10 A10', 'Å2 A02 Z3', true),
        pier('de', 2, 'Å10 Ä2', 'Å10 A10'),
      ],
    },
  },
]
