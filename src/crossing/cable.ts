import { unpairedSurrogate } from '../lib/unicode.ts'
import type { Board, Stage } from './rules.ts'

type Encoding = 'UTF-8' | 'UTF-16' | 'UTF-32' | 'Grapheme'
type Gate = { encoding: Encoding; width: number; form?: 'NFC' | 'NFD' }
export type CableSpec = { lines: (Gate & { start: string; goal: string })[] }

export const cableRules = [
  'Choose a queue, then a different receiver. The front travels first.',
  'Each gate takes as many whole characters as fit. The capacity bar shows how much space each piece uses. Dashed pieces preview the receiving queue.',
  'The packet joins the back of the receiving queue.',
  'Match the gold queues exactly. Each queue holds up to six pieces.',
]

const encoder = new TextEncoder()
const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' })
const capacity = 6

export function clusters(text: string) {
  return Array.from(segmenter.segment(text), ({ segment }) => segment)
}

export function packet(text: string, gate: Gate) {
  if (unpairedSurrogate(text) !== undefined) throw new Error('Unpaired surrogate in radio signal.')
  let used = 0
  let prefix = ''
  const pieces = gate.encoding === 'Grapheme' ? clusters(text) : Array.from(text)
  const tiles = pieces.map((glyph) => {
    const units =
      gate.encoding === 'UTF-8'
        ? encoder.encode(glyph).length
        : gate.encoding === 'UTF-16'
          ? glyph.length
          : 1
    used += units
    const fits = used <= gate.width
    if (fits) prefix += glyph
    return { glyph, units, fits }
  })
  return { tiles, prefix, rest: text.slice(prefix.length) }
}

export function cableInitial(spec: CableSpec): Board {
  return spec.lines.map((line) => line.start)
}

export function cableSolved(spec: CableSpec, board: Board) {
  return board.length === spec.lines.length && spec.lines.every((line, i) => line.goal === board[i])
}

export function cableMove(
  spec: CableSpec,
  board: Board,
  from: number,
  to: number,
): { board: Board; piece: string } | { error: string } {
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    !spec.lines[from] ||
    !spec.lines[to] ||
    board.length !== spec.lines.length
  ) {
    return { error: 'Choose a queue and a receiver.' }
  }
  if (from === to) return { error: 'Choose a different receiver.' }
  if (!board[from]) return { error: 'This queue is empty.' }
  const { prefix, rest } = packet(board[from], spec.lines[to])
  if (!prefix) return { error: 'The first piece is too wide for this gate.' }
  if (unpairedSurrogate(board[to]) !== undefined)
    throw new Error('Unpaired surrogate in radio signal.')
  const joined = board[to] + prefix
  const form = spec.lines[to].form
  const arrival = form ? joined.normalize(form) : joined
  if ([...arrival].length > capacity) return { error: 'This queue holds only six pieces.' }
  const next = board.slice()
  next[from] = rest
  next[to] = arrival
  return { board: next, piece: prefix }
}

export function validateCable(spec: CableSpec): void {
  if (spec.lines.length !== 3) throw new Error('Expected three queues.')
  const transforms = spec.lines.some((line) => line.form)
  const inventory = (key: 'start' | 'goal') =>
    spec.lines
      .flatMap((line) => [...(transforms ? line[key].normalize('NFD') : line[key])])
      .sort()
      .join('')
  for (const line of spec.lines) {
    if (
      !['UTF-8', 'UTF-16', 'UTF-32', 'Grapheme'].includes(line.encoding) ||
      (line.encoding === 'Grapheme' && line.width !== 1) ||
      !Number.isInteger(line.width) ||
      line.width < 1 ||
      line.width > 4
    ) {
      throw new Error('Invalid receiver gate.')
    }
    if (line.form && !['NFC', 'NFD'].includes(line.form))
      throw new Error('Invalid receiver transform.')
    for (const text of [line.start, line.goal]) {
      if (unpairedSurrogate(text) !== undefined || [...text].length > capacity)
        throw new Error('Invalid queue.')
    }
  }
  if (inventory('start') !== inventory('goal'))
    throw new Error('The signals must conserve their pieces.')
  if (cableSolved(spec, cableInitial(spec))) throw new Error('The queues already match.')
}

function channel(start: string[], goal: string[], forms: Gate['form'][] = []): CableSpec {
  const encodings: Encoding[] = ['UTF-8', 'UTF-16', 'UTF-32']
  return {
    lines: encodings.map((encoding, i) => ({
      encoding,
      width: i === 0 ? 4 : 2,
      start: start[i],
      goal: goal[i],
      form: forms[i],
    })),
  }
}

export const cableStages: Stage[] = [
  {
    name: 'Broken bearing',
    radio: 'Tower? Spare set here. I’m only getting the start of your message.',
    reply: 'There you are. You sound like you’re right beside me.',
    instruction: 'Tap a queue. Preview the receivers, then tap one to send.',
    fact: 'The fish occupies two UTF-16 code units. A occupies just one, so the two cannot fit together in a two-unit packet.',
    cable: channel(['A🐟', 'B', '⚓'], ['🐟', 'BA', '⚓']),
    docks: [],
    routes: [],
  },
  {
    name: 'Cross talk',
    radio: 'Hang on. Someone’s talking over you. One at a time, please.',
    reply: 'There. I can hear you both now.',
    instruction: 'The gate takes the longest row that fits. New arrivals go at the back.',
    fact: 'Each Unicode scalar value occupies one UTF-32 code unit, including the fish and anchor.',
    cable: channel(['A⚓B', '🐟', 'C'], ['BC', '⚓', '🐟A']),
    docks: [],
    routes: [],
  },
  {
    name: 'Weather report',
    radio: 'I caught the first half of the forecast. Did you get the rest?',
    reply: 'Clear by morning. Well, they’ve been wrong before.',
    fact: 'In UTF-8, 灯 uses three bytes. There’s room for one more letter.',
    cable: channel(['灯AB', '🐟', '⚓C'], ['B⚓C', 'A🐟', '灯']),
    docks: [],
    routes: [],
  },
  {
    name: 'Long wave',
    radio: 'That last call got cut off. Was that somebody laughing?',
    reply: 'That’s a familiar laugh. Give me a minute.',
    fact: 'Å takes two bytes in UTF-8 and one slot in UTF-16.',
    cable: channel(['🐟A', 'BÅ⚓', 'C'], ['A⚓', 'B', 'Å🐟C']),
    docks: [],
    routes: [],
  },
  {
    name: 'Wrong shore',
    radio: 'Somebody just coughed right into the mic. Who’s out there?',
    reply: 'Whoever it is, they’ve got the forecast turned up loud.',
    fact: 'The fish and lamp each occupy one UTF-32 unit. In UTF-16 the fish needs two units; the lamp needs one.',
    cable: channel(['A🐟', '灯ÅB', '⚓'], ['A', '⚓Å灯B', '🐟']),
    docks: [],
    routes: [],
  },
  {
    name: 'Double image',
    radio: 'Same call sign on both sets. One’s coming through in two parts.',
    reply: 'That’s the fishing fleet. What are they doing out this late?',
    instruction: 'The gate measures first. Watch what the Press and Split deliver.',
    fact: 'É uses one UTF-16 code unit; decomposed E plus acute uses two. NFC and NFD preserve its canonical identity.',
    cable: channel(['E\u0301A', '🐟', '⚓B'], ['B', 'AÉ', '🐟⚓'], [undefined, 'NFC', 'NFD']),
    docks: [],
    routes: [],
  },
  {
    name: 'Open channel',
    radio: 'Three boats calling at once. I can see the island lights from here.',
    reply: 'There they are. All three of them, falling in behind me.',
    fact: 'An NFC receiver composes E and acute to É; an NFD receiver decomposes É to two scalar values.',
    cable: channel(['É⚓', 'A', '🐟B'], ['B', '🐟⚓E\u0301', 'A'], ['NFC', 'NFD']),
    docks: [],
    routes: [],
  },
]
