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
  flagsOnly?: boolean
  views: Lookout[]
}

export const buntingRules = [
  'Lift a flag and place it between flags on the same line. A new position can change the groups on both lines.',
  'When the rope is open, you can also lift individual pieces. A tied piece stays in its original slot.',
  'Match the count and every gold flag. "Any" matches one flag.',
  'The bow misses the first piece. The camera counts stitches instead. A double stitch takes two units.',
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

// Zero identifies the loose pieces. Each lookout has its own set of seams.
// Store the physical slot below each flag so a move always refers to the same rope.
export function bands(spec: BuntingSpec, board: Board) {
  const rows = spec.views.map((view, index) => {
    const sight = observe(board, view)
    let start = sight.start ?? 0
    const pieces = (sight.flags ?? []).map((text) => {
      const offset = start
      start += [...text].length
      return { text, start: offset, end: start, id: (index + 1) * 100 + offset }
    })
    return { view, sight, pieces }
  })
  const rope = spec.flagsOnly
    ? []
    : board.map((text, start) => ({ text, start, end: start + 1, id: start }))
  return { rows, rope }
}

export function buntingMove(
  spec: BuntingSpec,
  board: Board,
  from: number,
  to: number,
): { board: Board; piece: string } | { error: string } {
  if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from < 0 || to < 0) {
    return { error: 'Choose a piece and a gap.' }
  }
  const row = Math.floor(from / 100)
  const start = from % 100
  let end = start + 1
  if (row === 0) {
    if (spec.flagsOnly || !board[start] || to > board.length)
      return { error: 'Lift a flag instead.' }
  } else {
    const pieces = bands(spec, board).rows[row - 1]?.pieces
    const flag = pieces?.find((piece) => piece.start === start)
    if (!flag || !pieces || (to !== board.length && !pieces.some((piece) => piece.start === to))) {
      return { error: 'Choose a gap on this line.' }
    }
    end = flag.end
  }
  if (to >= start && to <= end) return { error: 'The rope would stay the same.' }
  const landing = to > start ? to - (end - start) : to
  if (spec.fixed?.some((index) => index >= Math.min(start, landing) && index < Math.max(end, to))) {
    return { error: 'A tied piece must stay in its slot.' }
  }
  const next = board.slice()
  const pieces = next.splice(start, end - start)
  next.splice(landing, 0, ...pieces)
  if (next.every((value, i) => value === board[i]))
    return { error: 'The rope would stay the same.' }
  return { board: next, piece: pieces.join('') }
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
    radio: 'Someone’s run flags up the mast. I can see a person and a wrench, but they’re apart.',
    reply: 'That’s our mechanic. I wondered where he’d got to.',
    instruction: 'Lift a piece, then tap a gap. Make one flag.',
    fact: 'The zero-width joiner between a person and a wrench lets the sequence form a single grapheme cluster.',
    bunting: { start: '🧑🔧' + join, views: [full('🧑‍🔧')] },
    docks: [],
    routes: [],
  },
  {
    name: 'Galley duty',
    radio: 'There’s the cook. They’re waving at each other across the deck.',
    reply: 'She’s saved him a plate. He’s been on duty since noon.',
    instruction: 'A skin tone travels with the picture just before it.',
    fact: 'An emoji modifier and a zero-width joiner can be part of the same grapheme cluster.',
    bunting: { start: '👨🍳🏽' + join + '👩🔧' + join, views: [full('👩🏽‍🍳', '👨‍🔧')] },
    docks: [],
    routes: [],
  },
  {
    name: 'Loose ends',
    radio: 'Every spring, Dad repainted UNICODD’s name. I’d untie these flags for him.',
    reply: 'Funny. I’d forgotten how bright they were.',
    instruction: 'Lift a whole flag from either line. Watch the other pairs shift.',
    fact: 'A flag emoji such as the Canadian flag is formed from a pair of regional indicator characters.',
    bunting: {
      start: '🇲🇸🇨🇽🇺🇦',
      flagsOnly: true,
      views: [full('🇨🇦', '🇺🇸', '🇲🇽'), bow(null, null, null)],
    },
    docks: [],
    routes: [],
  },
  {
    name: 'From the bow',
    radio: 'I took a picture from the bow. That’s a different set of flags.',
    reply: 'Same rope. The first little piece is hidden behind the mast.',
    instruction: 'The bow misses the first piece. Match both lines. "Any" matches one flag.',
    fact: 'Hide the first regional indicator and the remaining letters pair up from a different starting point.',
    bunting: {
      start: '🇲🇸🇨🇷🇦🇽🇺🇧',
      flagsOnly: true,
      views: [full('🇨🇦', null, null, '🇧🇷'), bow(null, '🇸🇲', null, null)],
    },
    docks: [],
    routes: [],
  },
  {
    name: 'Invisible knot',
    radio: 'Someone’s tied a knot halfway along. I can’t get it loose.',
    reply: 'There’s a little gap now, between the cook and the mechanic.',
    instruction: 'A tied piece stays in its slot. Which invisible piece joins the pictures?',
    fact: 'A zero-width space forms a separate group here, while a zero-width joiner binds the person and tool in each emoji.',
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
    radio: 'The old camera’s cropped the start of the rope. The picture’s broken up.',
    reply: 'There’s the wrench. I can read the direction board now.',
    instruction: 'The camera cuts in UTF-16 units. A double stitch takes two.',
    fact: 'The camera skips three UTF-16 code units, not three Unicode characters. A cut inside a surrogate pair is invalid.',
    bunting: {
      start: '🇺🇨🔧🧑🇦🇸' + join + '🇲🇽',
      views: [
        full(null, null, '🇺🇸', '🇲🇽'),
        { name: 'Camera', cut: 3, unit: 'utf16', flags: ['🔧', '🇨🇦', null, '🇲🇽'] },
      ],
    },
    docks: [],
    routes: [],
  },
]
