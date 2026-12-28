import { evaluate } from '../lib/wasm/pkg/unicodd_core.js'
import { unpairedSurrogate } from '../lib/unicode.ts'
import type { Evaluation, Program, Result } from '../types.ts'
import type { Board, Stage } from './rules.ts'

export const dieNames = {
  press: 'NFKC',
  upper: 'Uppercase',
  lower: 'Lowercase',
  turkish: 'Turkish lower',
  skeleton: 'Skeleton',
  caseFold: 'Case fold',
}
export type Die = keyof typeof dieNames
export type PrintSpec = {
  start: string
  goal: string
  dies: { kind: Die; uses: number }[]
}

export const printRules = [
  'Tap one tile, or tap both ends of a span of up to three tiles.',
  'Each stamp previews its result on the selected span. Tap it to print.',
  'Each brass stud is one use. Match the gold ticket exactly. Spare uses are fine.',
  'The press uses compatibility normalization. The skeleton stamp redraws lookalikes.',
]

const encode = (data: unknown) => new TextEncoder().encode(JSON.stringify(data))
const programs = new Map<Die, Uint8Array>()
const cache = new Map<string, string>()

function transform(kind: 'caseFold' | 'skeleton', text: string) {
  let program = programs.get(kind)
  if (!program) {
    const graph: Program = {
      version: 1,
      inputs: ['text'],
      nodes: [
        { id: 'source', op: 'input', input: 'text' },
        { id: 'stamp', op: kind, args: ['source'] },
        { id: 'same', op: 'textEqual', args: ['source', 'stamp'] },
      ],
      checks: [{ id: 'same', node: 'same', expected: false }],
    }
    program = encode(graph)
    programs.set(kind, program)
  }
  const result: Result<Evaluation> = JSON.parse(evaluate(program, encode({ text }), true))
  const value = result.ok && result.value.trace?.find((record) => record.id === 'stamp')?.result
  if (!value || value.type !== 'text') throw new Error('The Unicode stamp could not run.')
  return value.value
}

export function stamp(kind: Die, text: string): string {
  if (unpairedSurrogate(text) !== undefined) throw new Error('Unpaired surrogate on ticket.')
  if (kind === 'press') return text.normalize('NFKC')
  if (kind === 'upper') return text.toUpperCase()
  if (kind === 'lower') return text.toLocaleLowerCase('en')
  if (kind === 'turkish') return text.toLocaleLowerCase('tr')
  const key = kind + ':' + text
  const cached = cache.get(key)
  if (cached !== undefined) return cached
  const printed = transform(kind, text)
  if (cache.size >= 256) cache.clear()
  cache.set(key, printed)
  return printed
}

export function printInitial(spec: PrintSpec): Board {
  return [spec.start, ...spec.dies.map((die) => String(die.uses))]
}

export function printSolved(spec: PrintSpec, board: Board): boolean {
  return board.length === spec.dies.length + 1 && board[0] === spec.goal
}

export function printMove(
  spec: PrintSpec,
  board: Board,
  from: number,
  to: number,
): { board: Board; piece: string } | { error: string } {
  const die = spec.dies[to]
  if (!Number.isInteger(to) || !die) return { error: 'Choose a stamp.' }
  if (!Number.isSafeInteger(from) || from < 0) return { error: 'Choose a span.' }
  const start = Math.floor(from / 3)
  const count = (from % 3) + 1
  const pieces = [...board[0]]
  if (start + count > pieces.length) return { error: 'Choose tiles on the ticket.' }
  if (Number(board[to + 1]) <= 0) return { error: 'This stamp has run out.' }
  const span = pieces.slice(start, start + count).join('')
  const piece = stamp(die.kind, span)
  if (piece === span) return { error: 'This stamp leaves the span unchanged.' }
  if (pieces.length - count + [...piece].length > 8)
    return { error: 'The ticket holds eight tiles.' }
  const next = board.slice()
  next[0] = [...pieces.slice(0, start), piece, ...pieces.slice(start + count)].join('')
  next[to + 1] = String(Number(next[to + 1]) - 1)
  return { board: next, piece }
}

export function validatePrint(spec: PrintSpec): void {
  for (const text of [spec.start, spec.goal]) {
    if (!text || [...text].length > 8 || unpairedSurrogate(text) !== undefined) {
      throw new Error('Expected one to eight intact characters on the ticket.')
    }
  }
  if (spec.start === spec.goal) throw new Error('The ticket already matches.')
  if (!spec.dies.length || spec.dies.length > 4) throw new Error('Expected one to four stamps.')
  const kinds = new Set<Die>()
  for (const { kind, uses } of spec.dies) {
    if (!Object.hasOwn(dieNames, kind) || kinds.has(kind)) throw new Error('Invalid stamp.')
    if (!Number.isInteger(uses) || uses < 1 || uses > 3) throw new Error('Invalid stamp count.')
    kinds.add(kind)
  }
}

function ticket(start: string, goal: string, ...kinds: Die[]): PrintSpec {
  const dies: PrintSpec['dies'] = []
  for (const kind of kinds) {
    const die = dies.find((item) => item.kind === kind)
    if (die) die.uses++
    else dies.push({ kind, uses: 1 })
  }
  return { start, goal, dies }
}

export const printStages: Stage[] = [
  {
    name: 'Old brass',
    radio: 'I found the old label maker under the chart table. Still got a roll in it.',
    reply: 'That’s the number on the first mooring. I’ll hang it on the rail.',
    instruction: 'Tap the first and last tiles of a span, then press a stamp.',
    fact: 'The compatibility press turns Ⅳ into two letters, I and V.',
    print: ticket('NºⅣ', 'NoIV', 'press'),
    docks: [],
    routes: [],
  },
  {
    name: 'Two for one',
    radio: 'There’s a box of brass stamps in here. You’d think Dad had bought the lot.',
    reply: 'He made that little handle himself. See the square nail?',
    fact: 'The capital form of ß can take two letters. Here the stamp prints SS.',
    print: ticket('ＡßⅡ', 'AsSII', 'press', 'press', 'upper', 'lower'),
    docks: [],
    routes: [],
  },
  {
    name: 'End of a word',
    radio: 'The crew from the south quay have painted their names over the old ones.',
    reply: 'I’ll put theirs up first. They’ve been out since dawn.',
    fact: 'Greek Σ becomes ς at the end of a word. The stamp sees only the selected span.',
    print: ticket('ΟΣΟΣ', 'οςοσ', 'lower', 'lower', 'lower'),
    docks: [],
    routes: [],
  },
  {
    name: 'Dotted glass',
    radio: 'One of the labels has a dot so small I thought it was a speck of salt.',
    reply: 'There it is again. I’ll stop rubbing it.',
    fact: 'In Turkish, I becomes ı and İ becomes i. English keeps an extra dot on İ.',
    print: ticket('İＩI', 'i\u0307ıi', 'press', 'lower', 'turkish'),
    docks: [],
    routes: [],
  },
  {
    name: 'Lookalikes',
    radio: 'Two boats with the same name? Wait, the paint on that one’s still wet.',
    reply: 'That’s a different boat all right. I can see the fresh paint from here.',
    fact: 'A Unicode skeleton can turn m into rn and erase a zero-width space.',
    print: ticket('КАm\u200bmß', 'KAmrnSS', 'skeleton', 'skeleton', 'upper'),
    docks: [],
    routes: [],
  },
  {
    name: 'Three tickets',
    radio: 'Last strip on the roll. I can fit three more names on it.',
    reply: 'They’re tied to the rail. Send the first boats in.',
    fact: 'Case folding makes σ and ς equal. Lowercasing preserves the difference.',
    print: ticket('ﬂКßΣς', 'FLKsSΣσ', 'upper', 'lower', 'skeleton', 'caseFold'),
    docks: [],
    routes: [],
  },
]
