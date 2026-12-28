import { unpairedSurrogate } from '../lib/unicode.ts'
import type { Board, Stage } from './rules.ts'

export type CableSpec = {
  lines: { start: string; goal: string; limit: number }[]
  lastSeamOnly?: boolean
}

export const cableRules = [
  'Choose one seam on each of two wires. Splice swaps everything to the right of both seams.',
  'A character can span several bytes. Both new wires must read as UTF-8 and fit their sockets.',
  'Match the gold signals exactly. Tap a flag to see its bytes.',
]

const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })

export function bytes(text: string) {
  if (unpairedSurrogate(text) !== undefined) throw new Error('Unpaired surrogate in radio signal.')
  return encoder.encode(text)
}

export function cableInitial(spec: CableSpec): Board {
  return spec.lines.map((line) => line.start)
}

export function cableSolved(spec: CableSpec, board: Board) {
  return board.length === spec.lines.length && spec.lines.every((line, i) => line.goal === board[i])
}

export function seamOffsets(spec: CableSpec, length: number) {
  if (spec.lastSeamOnly) return [length - 1]
  return Array.from({ length: length - 1 }, (_, i) => i + 1)
}

export function socketDepth(signal: Uint8Array, offset: number) {
  let end = offset
  while (end < signal.length && (signal[end] & 0xc0) === 0x80) end++
  return end - offset
}

export function cableMove(
  spec: CableSpec,
  board: Board,
  from: number,
  to: number,
): { board: Board; piece: string } | { error: string } {
  const a = Math.floor(from / 100)
  const b = Math.floor(to / 100)
  const cutA = from % 100
  const cutB = to % 100
  if (
    !Number.isSafeInteger(from) ||
    !Number.isSafeInteger(to) ||
    !spec.lines[a] ||
    !spec.lines[b] ||
    board.length !== spec.lines.length
  )
    return { error: 'Choose a seam on each wire.' }
  if (a === b) return { error: 'Choose a second wire.' }
  const left = bytes(board[a])
  const right = bytes(board[b])
  if (cutA <= 0 || cutB <= 0 || cutA >= left.length || cutB >= right.length) {
    return { error: 'Choose a seam between two bytes.' }
  }
  if (spec.lastSeamOnly && (cutA !== left.length - 1 || cutB !== right.length - 1)) {
    return { error: 'Only the last seams are open.' }
  }
  const firstDepth = socketDepth(left, cutA)
  const secondDepth = socketDepth(right, cutB)
  if (firstDepth !== secondDepth) {
    const unit = firstDepth === 1 ? 'byte' : 'bytes'
    return {
      error: firstDepth + ' ' + unit + ' needed here, ' + secondDepth + ' there. Match the teeth.',
    }
  }
  const first = new Uint8Array(cutA + right.length - cutB)
  const second = new Uint8Array(cutB + left.length - cutA)
  first.set(left.subarray(0, cutA))
  first.set(right.subarray(cutB), cutA)
  second.set(right.subarray(0, cutB))
  second.set(left.subarray(cutA), cutB)
  const next = board.slice()
  try {
    next[a] = decoder.decode(first)
    next[b] = decoder.decode(second)
  } catch {
    return { error: 'This splice would break a character.' }
  }
  if (first.length > spec.lines[a].limit || second.length > spec.lines[b].limit) {
    return { error: 'The new tail is too long for this wire.' }
  }
  if (next[a] === board[a] && next[b] === board[b]) {
    return { error: 'These tails are identical.' }
  }
  return { board: next, piece: next[a] }
}

export function validateCable(spec: CableSpec): void {
  if (spec.lines.length < 2 || spec.lines.length > 3)
    throw new Error('Expected two or three wires.')
  const inventory = (key: 'start' | 'goal') =>
    spec.lines
      .flatMap((line) => [...bytes(line[key])])
      .sort((a, b) => a - b)
      .join(',')
  for (const line of spec.lines) {
    if (!Number.isInteger(line.limit) || line.limit < 2 || line.limit > 8) {
      throw new Error('Wire capacity must be two to eight bytes.')
    }
    for (const signal of [line.start, line.goal]) {
      if (bytes(signal).length < 2 || bytes(signal).length > line.limit) {
        throw new Error('Signal must fit its wire and have a seam.')
      }
    }
  }
  if (inventory('start') !== inventory('goal')) throw new Error('The signals must conserve bytes.')
  if (cableSolved(spec, cableInitial(spec))) throw new Error('The wires are already connected.')
}

function wire(
  start: string,
  goal: string,
  limit = Math.max(bytes(start).length, bytes(goal).length),
) {
  return { start, goal, limit }
}

export const cableStages: Stage[] = [
  {
    name: 'Broken bearing',
    radio: 'Tower? I’m losing you. I’ll try the spare set.',
    reply: 'There you are. You sound like you’re right beside me.',
    instruction: 'Tap the two glowing seams. Splice swaps the tails to their right.',
    fact: 'One byte turned ↓ into ↑. Each arrow takes three bytes in UTF-8.',
    cable: { lines: [wire('↓', '↑'), wire('⚑', '⚓')], lastSeamOnly: true },
    docks: [],
    routes: [],
  },
  {
    name: 'Cross talk',
    radio: 'Hang on. Someone’s talking over you.',
    reply: 'There. I can hear you both now.',
    instruction: 'Match the teeth on each seam. Tap a gold flag to see its bytes.',
    fact: 'Ó takes two bytes. Its last byte is also the last byte of ⚓.',
    cable: { lines: [wire('⚓X', '⚑X'), wire('ÑY', 'ÓY')] },
    docks: [],
    routes: [],
  },
  {
    name: 'Weather report',
    radio: 'I caught the first half of the forecast. Did you get the rest?',
    reply: 'Clear by morning. Well, they’ve been wrong before.',
    instruction: 'A splice carries the whole tail, even across a gap between characters.',
    fact: 'Bytes starting with 10 in binary continue a character. In hex, that’s 80 through BF.',
    cable: { lines: [wire('↓☀', '↑B'), wire('⚑A', '⚓A'), wire('★B', '★☀')] },
    docks: [],
    routes: [],
  },
  {
    name: 'Long wave',
    radio: 'Listen. Is that somebody laughing?',
    reply: 'That’s a familiar laugh. Give me a minute.',
    fact: '🔑 and 🔒 each take four UTF-8 bytes. Only the last one changes.',
    cable: { lines: [wire('🔑A', '🔒B'), wire('→B', '↓A'), wire('⚓C', '⚑C')] },
    docks: [],
    routes: [],
  },
  {
    name: 'Wrong shore',
    radio: 'Somebody just coughed right into the mic. Who’s out there?',
    reply: 'Well, whoever it is, they’ve got the weather set on loud.',
    instruction: 'The little teeth on a seam count the bytes left in the character.',
    fact: '☂ and 😂 end in the same two bytes. Their different beginnings give them different meanings.',
    cable: { lines: [wire('⚓A', '☂A'), wire('😂B', '🚓B')] },
    docks: [],
    routes: [],
  },
  {
    name: 'Double image',
    radio: 'I’m hearing two voices now. One’s out by the point.',
    reply: 'That’s the fishing fleet. What are they doing out this late?',
    instruction: 'Two signals can look alike. The receiver checks every byte.',
    fact: 'É can take two bytes, or three as E followed by a separate accent.',
    cable: { lines: [wire('AÉX', 'AE\u0301Z'), wire('BE\u0301Y', 'BÁX'), wire('CÁZ', 'CÉY')] },
    docks: [],
    routes: [],
  },
  {
    name: 'Open channel',
    radio: 'Three boats calling at once. I can see the island lights from here.',
    reply: 'I can hear all three now. Å, Z and A. They’re coming in behind me.',
    fact: 'Precomposed Å uses two bytes. A plus a separate ring takes three.',
    cable: { lines: [wire('Å★⚑', 'Å↑☀'), wire('Z↓☀', 'Z⚓→'), wire('A⚑→', 'A★⚑')] },
    docks: [],
    routes: [],
  },
]
