import type { Dock, Stage } from './rules.ts'
import { cableStages } from './cable.ts'
import { fleetStages } from './fleet.ts'
import { buntingStages } from './bunting.ts'
import { mirrorStages } from './mirror.ts'
import { printStages } from './print.ts'

const acute = '\u0301'
const grave = '\u0300'
const ring = '\u030a'
const slash = '\u0338'
const circumflex = '\u0302'
const dotBelow = '\u0323'

function dock(position: string, start = '', goal = '', kind?: Dock['kind']): Dock {
  return { x: Number(position[0]), y: Number(position[1]), start, goal, kind }
}

const lights: Stage[] = [
  {
    name: 'First light',
    radio: 'Tower? It’s Nell. The channel’s gone dark. Can you see my bow light?',
    reply: 'There you are. I’d know that light anywhere.',
    fact: 'The accent is a character of its own. It can ride on a letter.',
    instruction: 'Drag the accent onto E, or tap one and then the other. Match the gold flag.',
    docks: [dock('01', acute), dock('21', 'E', 'É')],
    routes: [[0, 1]],
  },
  {
    name: 'Crosswind',
    radio: 'The letters are still there. It’s the little strokes that blew off course.',
    reply: 'Both lit. I’ll take her between them.',
    fact: 'These two accents even have neighbouring numbers, U+0300 and U+0301.',
    instruction: 'The last piece lifts first. Match both flags at once.',
    docks: [dock('01', 'A' + acute, 'À'), dock('21', 'E' + grave, 'É'), dock('10')],
    routes: [
      [0, 1],
      [0, 2],
      [1, 2],
    ],
  },
  {
    name: 'Twins',
    radio: 'Two identical lights. Dad used to call them us.',
    reply: 'He always did get us mixed up in the fog.',
    fact: 'É fits in one code point or two. Both spellings look alike.',
    instruction: 'A Split dock pulls a signal apart when it lands.',
    docks: [
      dock('00', 'É', 'E'),
      dock('20', 'E' + acute, 'E'),
      dock('11', '', '', 'split'),
      dock('02', 'A', 'Á'),
      dock('22', 'O', 'Ó'),
    ],
    routes: [
      [0, 2],
      [1, 2],
      [2, 3],
      [2, 4],
      [1, 4],
    ],
  },
  {
    name: 'False friend',
    radio: 'Keep the arrow clear. The two boats behind me need it.',
    reply: 'They’re following me in.',
    instruction: 'Waves block loose marks. A Press joins pieces that fit.',
    dies: ['O' + slash, '→' + slash],
    fact: 'Ø is a letter in its own right. The slash on O stays separate. ↛ can split into → and a slash.',
    docks: [
      dock('00', 'O', 'O'),
      dock('10', slash),
      dock('02', '→', '→'),
      dock('01', '', '', 'press'),
      dock('11', '', '', 'split'),
      dock('21', '=', '≠'),
    ],
    routes: [
      [0, 3],
      [1, 3],
      [2, 3],
      [3, 4, 'swell'],
      [4, 5, 'oneway'],
    ],
  },
  {
    name: 'Crown',
    radio: 'There was a ring of lights on the old pier. Do you remember the top one?',
    reply: 'I used to climb out and kick the post when it went dark.',
    dies: ['A' + ring + acute, 'A' + acute + ring],
    fact: 'The ring and acute share a rank. The Press keeps their order.',
    instruction: 'A dock has room for three parts, even when they fuse.',
    docks: [
      dock('00', ring + acute),
      dock('02', 'A'),
      dock('01', '', '', 'press'),
      dock('11'),
      dock('21', '', 'Ǻ'),
    ],
    routes: [
      [0, 2],
      [1, 2],
      [2, 3, 'swell'],
      [3, 4, 'swell'],
    ],
  },
  {
    name: 'Customs',
    radio: 'I’ve got one passenger tonight. Didn’t expect anyone on the very last run.',
    reply: 'He brought a folding chair. Sitting right out on the car deck.',
    dies: ['A' + ring + acute, 'A' + acute + ring],
    fact: 'The same ring can turn A into Å and U into Ů.',
    docks: [
      dock('00', 'Ǻ', 'A'),
      dock('01', '', '', 'split'),
      dock('02', '', 'É'),
      dock('11', '', '', 'press'),
      dock('21', '', '', 'split'),
      dock('20', 'U', 'Ů'),
      dock('12', 'E'),
    ],
    routes: [
      [0, 1],
      [1, 2],
      [1, 3],
      [3, 4, 'swell'],
      [4, 5, 'oneway'],
      [2, 6],
      [3, 6],
    ],
  },
  {
    name: 'Low hum',
    radio: 'My radio’s picking up a hum. Is that coming from your end?',
    reply: 'There it is again. Low as a bell.',
    dies: ['A' + circumflex + dotBelow, 'A' + dotBelow + circumflex],
    fact: 'The dot below sorts ahead of the accent above. Both orders give Ậ.',
    instruction: 'Watch where the dot settles when a signal splits.',
    docks: [
      dock('00', circumflex),
      dock('02', dotBelow),
      dock('01', 'A', '', 'press'),
      dock('11', '', '', 'split'),
      dock('20', 'E', 'Ê'),
      dock('22', 'O', 'Ọ'),
      dock('21', '', 'A'),
    ],
    routes: [
      [0, 2, 'oneway'],
      [1, 2, 'oneway'],
      [2, 3, 'swell'],
      [3, 4],
      [3, 5],
      [3, 6],
    ],
  },
  {
    name: 'Undertow',
    instruction: 'The Press sorts the strokes before it joins them.',
    radio: 'Tower, you’re breaking up. I’m going to try the other set.',
    reply: 'Still with me? The lamps are clear. I can barely hear you.',
    dies: ['Á' + dotBelow, 'A' + dotBelow + acute],
    fact: 'The Press takes Á apart first. A and the dot form Ạ. The acute stays loose.',
    docks: [
      dock('00', 'Á', 'Ẹ'),
      dock('01', '', '', 'press'),
      dock('02', 'E', 'Ạ'),
      dock('11'),
      dock('10', dotBelow),
      dock('12', dotBelow),
      dock('21', 'U', 'Ú'),
    ],
    routes: [
      [0, 1],
      [1, 2],
      [1, 3],
      [1, 4],
      [1, 5],
      [3, 6],
    ],
  },
]

export const chapters = [
  { name: 'Lights', stops: lights },
  { name: 'Radio', stops: cableStages },
  { name: 'Bunting', stops: buntingStages },
  { name: 'Signs', stops: mirrorStages },
  { name: 'Print', stops: printStages },
  { name: 'Fleet', stops: fleetStages },
]

export const stages = chapters.flatMap((chapter) => chapter.stops)
