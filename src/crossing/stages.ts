import type { Dock, Stage } from './rules.ts'
import { cableStages } from './cable.ts'
import { fleetStages } from './fleet.ts'
import { buntingStages } from './bunting.ts'
import { mirrorStages } from './mirror.ts'
import { printStages } from './print.ts'
import { narrowsStages } from './narrows.ts'
import { registryStages } from './registry.ts'
import { expertStages } from './expertStages.ts'

const acute = '\u0301'
const grave = '\u0300'
const circumflex = '\u0302'
const dotBelow = '\u0323'

function dock(position: string, start = '', goal = '', kind?: Dock['kind']): Dock {
  return { x: Number(position[0]), y: Number(position[1]), start, goal, kind }
}

const lights: Stage[] = [
  {
    name: 'First light',
    radio: 'Tower, UNICODD calling. It’s Nell. The channel’s gone dark. Can you see my bow light?',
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
    fact: 'The grave and acute are different combining marks. Moving them changes which letter carries each mark.',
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
    radio: 'From out here those two look the same. Dad used to call them us.',
    reply: 'He always did get us mixed up in the fog.',
    fact: 'É fits in one code point or two. Both spellings look alike.',
    instruction: 'Two lights, two spellings. Watch what lands on Split.',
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
    name: 'Rough water',
    radio: 'The near lights are clear. Can you get that last little mark across the water?',
    reply: 'There. I can make out the steps now.',
    instruction: 'Waves only let letters through.',
    fact: 'The Press makes Â from A and a circumflex. Split gives the two pieces back.',
    docks: [
      dock('00', circumflex),
      dock('01', 'A', 'A', 'press'),
      dock('11', '', '', 'split'),
      dock('21', 'O', 'Ô'),
    ],
    routes: [
      [0, 1],
      [1, 2, 'swell'],
      [2, 3],
    ],
  },
  {
    name: 'Low hum',
    radio: 'Two little marks still to go. What’s that hum on your set?',
    reply: 'Both lights are clear now. That hum’s still there, low as a bell.',
    fact: 'On A, either order of these two marks composes to Ậ. Split gives A, dot below, then circumflex.',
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
      [0, 2],
      [1, 2],
      [2, 3, 'swell'],
      [3, 4],
      [3, 5],
      [3, 6],
    ],
  },
  {
    name: 'Customs',
    radio: 'One passenger on our last run. He said he came to see UNICODD home.',
    reply: 'He brought a folding chair. Sitting right out on the car deck.',
    fact: 'Ậ contains two combining marks. Split separates them; the dot can move to O and the circumflex to E.',
    docks: [
      dock('00', 'Ậ', 'A'),
      dock('01', '', '', 'split'),
      dock('02', 'O', 'Ọ'),
      dock('11', '', '', 'press'),
      dock('21', '', '', 'split'),
      dock('20', 'E', 'Ê'),
    ],
    routes: [
      [0, 1],
      [1, 2],
      [1, 3],
      [3, 4, 'swell'],
      [4, 5],
    ],
  },
  {
    name: 'Return passage',
    radio: 'There was a ring of lights on the old pier. Do you remember the top one?',
    reply: 'I used to climb out and kick the post when it went dark.',
    fact: 'Ọ and Ạ each fit in a single code point. A precomposed letter can carry a mark across the swell.',
    docks: [
      dock('00', 'A', 'Ạ'),
      dock('02', circumflex),
      dock('01', '', '', 'press'),
      dock('10', '', '', 'split'),
      dock('20', 'Ọ', 'Ê'),
      dock('22', 'E', 'O'),
      dock('12', '', '', 'press'),
    ],
    routes: [
      [0, 2],
      [1, 2],
      [2, 3, 'swell'],
      [3, 4],
      [3, 6],
      [6, 4],
      [6, 5],
      [6, 2, 'swell'],
    ],
  },
  {
    name: 'Undertow',
    radio: 'The last lights are still wrong. You’re breaking up, Tower.',
    reply: 'Lamps clear. I’m losing your voice. I’ll try the spare set.',
    fact: 'Split decomposes Ậ into A, dot below and circumflex in canonical order. Press can compose those pieces again.',
    docks: [
      dock('00', 'Ậ', 'Â'),
      dock('02', 'E', 'Ệ'),
      dock('01', '', '', 'split'),
      dock('11', '', '', 'press'),
      dock('21', '', '', 'split'),
      dock('20', 'Ộ', 'Ọ'),
      dock('22', '', '', 'press'),
    ],
    routes: [
      [0, 2],
      [1, 2],
      [2, 3],
      [3, 4, 'swell'],
      [4, 5],
      [4, 6],
      [6, 5],
      [6, 3, 'swell'],
    ],
  },
]

export type Chapter = {
  name: string
  stops: Stage[]
  requires?: Record<string, number>
  expertOf?: string
}

export const storyChapters: Chapter[] = [
  { name: 'Lights', stops: lights },
  { name: 'Radio', stops: cableStages },
  { name: 'Bunting', stops: buntingStages },
  { name: 'Signs', stops: mirrorStages },
  { name: 'Print', stops: printStages },
  { name: 'Fleet', stops: fleetStages },
  { name: 'Narrows', stops: narrowsStages, requires: { Lights: 3, Radio: 3, Bunting: 2 } },
  { name: 'Registry', stops: registryStages, requires: { Print: 2, Fleet: 3 } },
]

// Append expert boards after the original voyage to preserve its stop indices and proofs.
export const chapters: Chapter[] = [
  ...storyChapters,
  ...storyChapters.map((chapter) => ({
    name: chapter.name + ' · Expert',
    expertOf: chapter.name,
    stops: expertStages[chapter.name],
    requires: { [chapter.name]: chapter.stops.length },
  })),
]
export const stages = chapters.flatMap((chapter) => chapter.stops)

// A side crossing takes place just after its latest prerequisite in the story,
// independent of when the player chooses it on the chart. Only the main voyage
// advances the full night toward Daybreak.
const mainStops = storyChapters
  .filter((chapter) => !chapter.requires)
  .flatMap((chapter) => chapter.stops)

export function storyProgress(index: number): number {
  if (index < 0) return 0
  if (index >= stages.length) return 1
  const stage = stages[index]
  const chapter = chapters.find((port) => port.stops.includes(stage))!
  if (chapter.expertOf) {
    const parent = storyChapters.find((item) => item.name === chapter.expertOf)!
    const anchor = storyProgress(stages.indexOf(parent.stops.at(-1)!))
    return Math.min(0.985, anchor + chapter.stops.indexOf(stage) * 0.004)
  }
  if (!chapter.requires) return mainStops.indexOf(stage) / mainStops.length

  const latest = Math.max(
    0,
    ...Object.entries(chapter.requires).map(([name, count]) => {
      const prerequisite = chapters.find((port) => port.name === name)?.stops[count - 1]
      return prerequisite ? mainStops.indexOf(prerequisite) + 1 : 0
    }),
  )
  const start = latest / mainStops.length
  const step = Math.min(0.02, (1 - start) / chapter.stops.length)
  return start + chapter.stops.indexOf(stage) * step
}
