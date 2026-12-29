import bidiFactory from 'bidi-js'
import type { Board, Stage } from './rules.ts'

export type MirrorSpec =
  | { kind: 'direction'; source: string; goal: string; dividers?: number[] }
  | {
      kind: 'wrap'
      source: string
      widths: [number, number]
      goal: [string[], string[]]
      joined?: number[]
    }

export const mirrorRules = [
  'Tap a hinge to split a panel or join its neighbours. The letters stay on the rail.',
  'Each panel follows its first strong letter, underlined on the rail. Hebrew reads ← and Latin reads →. A panel without either reads →.',
  'Numbers keep their digits in order. An angle can turn around in a right-to-left run.',
  'Match the picture on the gold sign. Any arrangement that works will do.',
]
export const wrapRules = [
  'Match both gold signs. Each has a different width.',
  'Tap a gap to keep the words on either side together. Tap it again to release them.',
  'A line fills from the left until the next group needs more room.',
]

const bidi = bidiFactory()

export function mirrorInitial(spec: MirrorSpec): Board {
  if (spec.kind === 'direction') return (spec.dividers ?? []).map(String)
  return [
    [...spec.source].map((glyph, i) => (spec.joined?.includes(i) ? '\u00a0' : glyph)).join(''),
  ]
}

export function hinges(source: string) {
  return [...source].flatMap((glyph, index) =>
    index && !(/\d/u.test(glyph) && /\d/u.test(source[index - 1])) ? [index] : [],
  )
}

// All authored signs use single BMP characters. Keep the original slot of
// each painted glyph so the viewer can follow it across the rail.
export function panels(source: string, board: Board) {
  const edges = [0, ...board.map(Number), source.length]
  return edges.slice(1).map((end, i) => {
    const start = edges[i]
    const text = source.slice(start, end)
    const first = text.search(/[A-Z\u05d0-\u05ea]/u)
    const direction = first >= 0 && /[\u05d0-\u05ea]/u.test(text[first]) ? 'rtl' : 'ltr'
    const resolved = bidi.getEmbeddingLevels(text, direction)
    const glyphs = bidi.getReorderedIndices(text, resolved).map((index) => {
      const glyph = text[index]
      return {
        index: start + index,
        glyph: resolved.levels[index] % 2 ? (bidi.getMirroredCharacter(glyph) ?? glyph) : glyph,
      }
    })
    return { start, end, direction, first: first < 0 ? -1 : start + first, glyphs }
  })
}

export function proof(source: string, board: Board) {
  return panels(source, board)
    .flatMap((panel) => panel.glyphs.map((item) => item.glyph))
    .join('')
}

// Each sign uses fixed-width Latin capitals. Only ordinary spaces may wrap.
export function wrap(text: string, width: number) {
  const rows: string[] = []
  for (const group of text.split(' ')) {
    const previous = rows.at(-1)
    if (previous && previous.length + 1 + group.length <= width) {
      rows[rows.length - 1] = previous + ' ' + group
    } else rows.push(group)
  }
  return rows.map((row) => row.replaceAll('\u00a0', ' '))
}

export function mirrorSolved(spec: MirrorSpec, board: Board) {
  if (spec.kind === 'direction') return proof(spec.source, board) === spec.goal
  return spec.widths.every(
    (width, i) => wrap(board[0], width).join('\n') === spec.goal[i].join('\n'),
  )
}

export function mirrorMove(
  spec: MirrorSpec,
  board: Board,
  from: number,
  to: number,
): { board: Board; piece: string } | { error: string } {
  if (!Number.isSafeInteger(from) || to !== 0 || from <= 0 || from >= spec.source.length) {
    return { error: 'Choose a position on the sign.' }
  }
  if (spec.kind === 'wrap') {
    if (spec.source[from] !== ' ') return { error: 'Choose a gap between words.' }
    const text = board[0]
    const next = text.slice(0, from) + (text[from] === ' ' ? '\u00a0' : ' ') + text.slice(from + 1)
    if (next.split(' ').some((word) => word.length > Math.min(...spec.widths))) {
      return { error: 'That group won’t fit the narrow sign.' }
    }
    return { board: [next], piece: next[from] }
  }
  if (!hinges(spec.source).includes(from)) return { error: 'The digits stay together.' }
  const divider = String(from)
  const next = board.includes(divider)
    ? board.filter((index) => index !== divider)
    : [...board, divider].sort((a, b) => Number(a) - Number(b))
  return { board: next, piece: spec.source[from] }
}

export function validateMirror(spec: MirrorSpec) {
  const start = mirrorInitial(spec)
  if (spec.kind === 'direction') {
    const allowed = hinges(spec.source)
    if (
      !/^[A-Z0-9<>•\u05d0-\u05ea]{2,12}$/u.test(spec.source) ||
      !/^[A-Z0-9<>•\u05d0-\u05ea]+$/u.test(spec.goal) ||
      spec.goal.length !== spec.source.length ||
      spec.dividers?.some(
        (index, i, all) => !allowed.includes(index) || (i > 0 && index <= all[i - 1]),
      )
    ) {
      throw new Error('Invalid directional sign.')
    }
  } else {
    if (
      !/^[A-Z]+(?: [A-Z]+)+$/u.test(spec.source) ||
      spec.widths.some((width) => !Number.isInteger(width) || width < 3 || width > 14) ||
      spec.joined?.some(
        (index, i, all) => spec.source[index] !== ' ' || all.indexOf(index) !== i,
      ) ||
      start[0].split(' ').some((group) => group.length > Math.min(...spec.widths))
    ) {
      throw new Error('Invalid wrapping sign.')
    }
    for (const [i, rows] of spec.goal.entries()) {
      if (rows.join(' ') !== spec.source || rows.some((row) => row.length > spec.widths[i])) {
        throw new Error('The target must fit and preserve the words.')
      }
    }
  }
  if (mirrorSolved(spec, start)) throw new Error('The sign already matches.')
}

function sign(
  name: string,
  radio: string,
  reply: string,
  fact: string,
  mirror: MirrorSpec,
  instruction?: string,
): Stage {
  return { name, radio, reply, instruction, fact, mirror, docks: [], routes: [] }
}

export const mirrorStages: Stage[] = [
  sign(
    'The other way',
    'I can see the dock. Which way does that little arrow point?',
    'Right. I’ll come in on that side.',
    'The sign still holds <. In a right-to-left run it can look like >.',
    { kind: 'direction', source: 'A<דנה', goal: 'Aהנד>' },
    'Tap the hinge after A. Watch the arrow turn.',
  ),
  sign(
    'Seat twelve',
    'Dana says she’s saved me a seat. Where did the number go?',
    'There it is. Twelve, right by the rail.',
    'The Hebrew name reads right to left. The digits still read left to right.',
    { kind: 'direction', source: 'A<דנה12', dividers: [2], goal: 'Aהנד>12' },
    'Each panel follows its first underlined letter.',
  ),
  sign(
    'The ticket',
    'Someone slipped a ticket under my door. Same name, but the number’s in the wrong place.',
    'I’ll keep it. Looks like she made it herself.',
    'An isolated span can move a whole number without reversing its digits.',
    { kind: 'direction', source: 'A<דנה12>B', dividers: [2, 5, 7], goal: 'AB<12הנד>' },
    'Tap a raised hinge to join two panels.',
  ),
  sign(
    'Two names',
    'There’s another name on the back of the ticket. I can’t quite make it out.',
    'Lev! He’s the one with the folding chair.',
    'The independent number panel keeps 12 left to right, while the angle signs mirror in the Hebrew panels.',
    { kind: 'direction', source: 'A<דנה12>לב', dividers: [2, 8], goal: 'Aהנד>12בל<' },
    'The names share a rail. Give each its own panel.',
  ),
  sign(
    'Red cup',
    'The sign over the tea urn has RED and CUP on different lines. That’ll be mine.',
    'It’s the chipped one. He remembers.',
    'A non-breaking space looks like an ordinary space. It keeps two words together.',
    {
      kind: 'wrap',
      source: 'ONE RED CUP OF TEA',
      widths: [7, 14],
      joined: [3],
      goal: [
        ['ONE', 'RED CUP', 'OF TEA'],
        ['ONE RED CUP', 'OF TEA'],
      ],
    },
    'Close a hinge to keep two words together. Match both signs.',
  ),
  sign(
    'By the rail',
    'He’s put the same sign on both sides of the deck. One board’s narrower.',
    'Hang on. What’s that clanking down below?',
    'The same non-breaking spaces can give different line breaks at different widths.',
    {
      kind: 'wrap',
      source: 'A SEAT FOR TWO BY THE RAIL',
      widths: [8, 14],
      joined: [1, 10, 21],
      goal: [
        ['A', 'SEAT FOR', 'TWO BY', 'THE RAIL'],
        ['A SEAT FOR', 'TWO BY THE', 'RAIL'],
      ],
    },
    'Both signs share the same spaces.',
  ),
]
