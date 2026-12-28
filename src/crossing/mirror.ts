import bidiFactory from 'bidi-js'
import type { Board, Stage } from './rules.ts'

export type MirrorSpec =
  | { kind: 'direction'; source: string; goal: string; boxes: number }
  | { kind: 'wrap'; source: string; widths: [number, number]; goal: [string[], string[]] }

export const mirrorRules = [
  'Match the gold sign exactly. The lower rail keeps the original letter order.',
  'Choose a direction, then tap the first and last letters to box a span. Tap a box to remove it.',
  'Each box reads independently. Auto follows its first strong letter.',
]
export const wrapRules = [
  'Match both gold signs. Each has a different width.',
  'Tap a gap to keep the words on either side together. Tap it again to release them.',
  'A line fills from the left until the next group needs more room.',
]

type Direction = 'rtl' | 'ltr' | 'auto'
const controls = { rtl: '\u2067', ltr: '\u2066', auto: '\u2068' }
export const directions: Direction[] = ['rtl', 'ltr', 'auto']
const bidi = bidiFactory()

export function mirrorInitial(spec: MirrorSpec): Board {
  return spec.kind === 'direction' ? [] : [spec.source]
}

export function boxes(board: Board) {
  return board.map((token) => {
    const [start, end, direction] = token.split('.').map(Number)
    return { start, end, direction: directions[direction] }
  })
}

export function proof(source: string, board: Board) {
  let text = ''
  let cursor = 0
  for (const { start, end, direction } of boxes(board)) {
    text +=
      source.slice(cursor, start) + controls[direction] + source.slice(start, end + 1) + '\u2069'
    cursor = end + 1
  }
  text += source.slice(cursor)
  const resolved = bidi.getEmbeddingLevels(text, 'ltr')
  return bidi
    .getReorderedIndices(text, resolved)
    .map((index) => {
      const glyph = text[index]
      if (/[\u2066-\u2069]/u.test(glyph)) return ''
      return resolved.levels[index] % 2 ? (bidi.getMirroredCharacter(glyph) ?? glyph) : glyph
    })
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
  if (
    !Number.isSafeInteger(from) ||
    !Number.isSafeInteger(to) ||
    from < 0 ||
    from >= spec.source.length
  ) {
    return { error: 'Choose a position on the sign.' }
  }
  if (spec.kind === 'wrap') {
    if (to !== 0 || spec.source[from] !== ' ') return { error: 'Choose a gap between words.' }
    const text = board[0]
    const next = text.slice(0, from) + (text[from] === ' ' ? '\u00a0' : ' ') + text.slice(from + 1)
    if (next.split(' ').some((word) => word.length > Math.min(...spec.widths))) {
      return { error: 'That group won’t fit the narrow sign.' }
    }
    return { board: [next], piece: next[from] }
  }
  const spans = boxes(board)
  if (to === -1) {
    const index = spans.findIndex((box) => box.start === from)
    if (index < 0) return { error: 'Choose a box to remove.' }
    return { board: board.filter((_, i) => i !== index), piece: spec.source[from] }
  }
  const end = Math.floor(to / directions.length)
  if (end <= from || end >= spec.source.length) return { error: 'Choose at least two characters.' }
  if (spans.some((box) => box.start <= end && box.end >= from)) {
    return { error: 'Boxes cannot overlap. Tap one to remove it.' }
  }
  if (spans.length >= spec.boxes) return { error: 'Remove a box to make room.' }
  const next = board.slice()
  const before = spans.findIndex((box) => box.start > from)
  next.splice(before < 0 ? next.length : before, 0, [from, end, to % directions.length].join('.'))
  return { board: next, piece: spec.source.slice(from, end + 1) }
}

export function validateMirror(spec: MirrorSpec) {
  if (spec.kind === 'direction') {
    if (
      !/^[A-Z0-9<>•\u05d0-\u05ea]{2,12}$/u.test(spec.source) ||
      !/^[A-Z0-9<>•\u05d0-\u05ea]+$/u.test(spec.goal) ||
      spec.goal.length !== spec.source.length ||
      ![1, 2].includes(spec.boxes)
    ) {
      throw new Error('Invalid directional sign.')
    }
  } else {
    if (
      !/^[A-Z]+(?: [A-Z]+)+$/u.test(spec.source) ||
      spec.widths.some((width) => !Number.isInteger(width) || width < 3 || width > 14)
    ) {
      throw new Error('Invalid wrapping sign.')
    }
    for (const [i, rows] of spec.goal.entries()) {
      if (rows.join(' ') !== spec.source || rows.some((row) => row.length > spec.widths[i])) {
        throw new Error('The target must fit and preserve the words.')
      }
    }
  }
  if (mirrorSolved(spec, mirrorInitial(spec))) throw new Error('The sign already matches.')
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
    { kind: 'direction', source: 'A<דנה•', goal: 'Aהנד>•', boxes: 1 },
    'Box a span by tapping its first and last characters. Match the gold sign.',
  ),
  sign(
    'Seat twelve',
    'Dana says she’s saved me a seat. Where did the number go?',
    'There it is. Twelve, right by the rail.',
    'The Hebrew name reads right to left. The digits still read left to right.',
    { kind: 'direction', source: 'Aדנה12•', goal: 'Aהנד12•', boxes: 1 },
    'The digits keep their order. Where will the number land?',
  ),
  sign(
    'The ticket',
    'Someone’s slipped a ticket under my door. Same name, same number.',
    'I’ll keep it. Looks like she made it herself.',
    'An isolated span can move a whole number without reversing its digits.',
    { kind: 'direction', source: 'A<דנה12•', goal: 'A12הנד>•', boxes: 1 },
  ),
  sign(
    'Two names',
    'There’s another name on the back of the ticket. I can’t quite make it out.',
    'Lev! He’s the one with the folding chair.',
    'Auto reads an isolated number from left to right. The arrow in the other box points right.',
    { kind: 'direction', source: 'A<דנה12•לב<•', goal: 'A<בל12•הנד•>', boxes: 2 },
    'Two boxes, each with its own direction.',
  ),
  sign(
    'Red cup',
    'He’s hung a little sign over the tea urn. I think that cup’s mine.',
    'It’s the chipped one. He remembers.',
    'A non-breaking space looks like an ordinary space. It keeps two words together.',
    {
      kind: 'wrap',
      source: 'ONE RED CUP',
      widths: [7, 9],
      goal: [
        ['ONE', 'RED CUP'],
        ['ONE', 'RED CUP'],
      ],
    },
    'Tap a gap to keep two words together. Match both signs.',
  ),
  sign(
    'By the rail',
    'Now he’s putting up a sign on both sides of the deck.',
    'Hang on. What’s that clanking down below?',
    'The same non-breaking spaces can give different line breaks at different widths.',
    {
      kind: 'wrap',
      source: 'A SEAT BY THE RAIL',
      widths: [8, 13],
      goal: [
        ['A', 'SEAT BY', 'THE RAIL'],
        ['A SEAT BY', 'THE RAIL'],
      ],
    },
    'Both signs share the same spaces.',
  ),
]
