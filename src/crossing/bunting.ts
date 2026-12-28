import { unpairedSurrogate } from '../lib/unicode.ts'
import type { Board, Stage } from './rules.ts'

export type Lookout = {
  name: string
  cut: number
  unit?: 'utf16'
  flags: (string | null)[]
}
export type BuntingSpec = {
  start: string
  fixed?: number[]
  views: Lookout[]
}

export const buntingRules = [
  'Lift one piece from the rope and place it in a gap. A locked piece stays in its original slot.',
  'Each lookout groups the visible pieces into flags. Match the count and every gold flag. A dash accepts any flag.',
  'A lookout may miss the first few pieces. The remaining pieces form new groups.',
]
const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' })

export function buntingInitial(spec: BuntingSpec): Board {
  return [...spec.start]
}

export function observe(board: Board, view: Lookout) {
  let start = view.cut
  if (view.unit === 'utf16') {
    let remaining = view.cut
    start = 0
    while (remaining > 0 && start < board.length) {
      remaining -= board[start++].length
    }
    if (remaining !== 0) return { error: 'The cut lands inside a character.' }
  }
  const text = board.slice(start).join('')
  if (unpairedSurrogate(text) !== undefined) throw new Error('Unpaired surrogate on the rope.')
  const flags = Array.from(segmenter.segment(text), ({ segment }) => segment)
  const matched =
    flags.length === view.flags.length &&
    view.flags.every((expected, i) => expected === null || expected === flags[i])
  return { flags, start, matched }
}

export function buntingSolved(spec: BuntingSpec, board: Board) {
  return spec.views.every((view) => observe(board, view).matched)
}

export function buntingMove(
  spec: BuntingSpec,
  board: Board,
  from: number,
  to: number,
): { board: Board; piece: string } | { error: string } {
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    !board[from] ||
    to < 0 ||
    to > board.length
  ) {
    return { error: 'Choose a piece and a gap.' }
  }
  if (spec.fixed?.includes(from)) return { error: 'This piece is tied down.' }
  const landing = to > from ? to - 1 : to
  if (
    spec.fixed?.some(
      (index) => index >= Math.min(from, landing) && index <= Math.max(from, landing),
    )
  ) {
    return { error: 'A tied piece must stay in its slot.' }
  }
  const next = board.slice()
  const [piece] = next.splice(from, 1)
  next.splice(landing, 0, piece)
  if (next.every((value, i) => value === board[i]))
    return { error: 'The rope would stay the same.' }
  return { board: next, piece }
}

export function validateBunting(spec: BuntingSpec) {
  const board = buntingInitial(spec)
  if (unpairedSurrogate(spec.start) !== undefined || board.length < 2 || board.length > 9) {
    throw new Error('Expected two to nine scalar pieces.')
  }
  if (spec.fixed?.some((index) => !Number.isInteger(index) || !board[index])) {
    throw new Error('Invalid fixed position.')
  }
  if (spec.views.length < 1 || spec.views.length > 2)
    throw new Error('Expected one or two lookouts.')
  for (const view of spec.views) {
    if (
      !Number.isInteger(view.cut) ||
      view.cut < 0 ||
      view.cut >= (view.unit === 'utf16' ? spec.start.length : board.length)
    ) {
      throw new Error('Invalid lookout cut.')
    }
    if (
      !view.flags.length ||
      view.flags.length > board.length ||
      view.flags.some(
        (flag) =>
          flag !== null &&
          (!flag ||
            unpairedSurrogate(flag) !== undefined ||
            Array.from(segmenter.segment(flag)).length !== 1),
      )
    )
      throw new Error('Expected one cluster per flag.')
  }
  if (buntingSolved(spec, board)) throw new Error('The rope is already correct.')
}

const join = '\u200d'
const space = '\u200b'
const full = (...flags: (string | null)[]): Lookout => ({ name: 'Deck', cut: 0, flags })
const bow = (...flags: (string | null)[]): Lookout => ({ name: 'Bow', cut: 1, flags })

export const buntingStages: Stage[] = [
  {
    name: 'One stitch',
    radio: 'Somebody’s run a line of flags up the mast. I can see a wrench.',
    reply: 'That’s our mechanic. I wondered where she’d got to.',
    instruction: 'Lift a piece, then tap a gap. Make one flag.',
    fact: 'The invisible joiner lets two pictures share a single flag.',
    bunting: { start: '🧑🔧' + join, views: [full('🧑‍🔧')] },
    docks: [],
    routes: [],
  },
  {
    name: 'Galley duty',
    radio: 'There’s the cook. They’re waving at each other across the deck.',
    reply: 'She’s saved him a plate. He’s been on duty since noon.',
    instruction: 'A skin tone travels with the picture just before it.',
    fact: 'A skin tone and a joiner can both sit inside one emoji.',
    bunting: { start: '👩🍳🏽' + join + '👨🔧' + join, views: [full('👩🏽‍🍳', '👨‍🔧')] },
    docks: [],
    routes: [],
  },
  {
    name: 'Loose ends',
    radio: 'I used to take those flags down every time a storm came through.',
    reply: 'Funny. I’d forgotten how bright they were.',
    instruction: 'Every pair of letters makes a flag. Watch the pairs shift.',
    fact: 'A country flag is made from two regional indicator letters.',
    bunting: { start: '🇦🇺🇸🇲🇽🇨', views: [full('🇨🇦', '🇺🇸', '🇲🇽')] },
    docks: [],
    routes: [],
  },
  {
    name: 'From the bow',
    radio: 'I took a picture from the bow. That’s a different set of flags.',
    reply: 'The first one’s tucked behind the mast. I see it now.',
    instruction: 'The bow misses the first piece. A dash accepts any flag.',
    fact: 'Remove the first regional letter and every pair can change.',
    bunting: { start: '🇺🇨🇲🇦🇽🇸', views: [full('🇨🇦', null, '🇲🇽'), bow('🇦🇺', '🇸🇲', null)] },
    docks: [],
    routes: [],
  },
  {
    name: 'Invisible knot',
    radio: 'Someone’s tied a knot halfway along. I can’t get it loose.',
    reply: 'There’s a gap now. I can see the rope through it.',
    instruction: 'A tied piece stays in its slot. Which invisible piece joins the pictures?',
    fact: 'A zero-width space makes a break. A zero-width joiner can bind two pictures.',
    bunting: {
      start: '🍳' + space + join + '👩👨🔧' + join,
      fixed: [4],
      views: [full('👩‍🍳', space, null), bow(null, '🍳', space, '👨‍🔧')],
    },
    docks: [],
    routes: [],
  },
  {
    name: 'Dress ship',
    radio: 'The old camera cuts off the first three units. Has it always done that?',
    reply: 'I can read the direction board now. Let me swing round for a better look.',
    instruction: 'The camera cuts in UTF-16 units. A double stitch takes two.',
    fact: 'UTF-16 needs two units for many emoji. A cut between them breaks the character.',
    bunting: {
      start: '🇺🇨🔧🧑🇦🇸' + join + '🇲🇽',
      views: [
        full('🧑‍🔧', null, '🇺🇸', '🇲🇽'),
        { name: 'Camera', cut: 3, unit: 'utf16', flags: ['🔧', '🇨🇦', null, '🇲🇽'] },
      ],
    },
    docks: [],
    routes: [],
  },
]
