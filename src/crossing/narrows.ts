import type { Stage } from './rules.ts'

export const narrowsStages: Stage[] = [
  {
    name: 'Two flags',
    radio: 'That little station on the reef takes a whole flag at once. I can see it from here.',
    reply: 'There’s the American flag. I thought they’d sent the Australian one.',
    instruction: 'The reef takes one group. Watch the flags change as letters leave the front.',
    fact: 'The UTF-16 gate can take one regional indicator from the front. The two remaining regional letters form a new flag.',
    cable: {
      lines: [
        { encoding: 'UTF-8', width: 4, start: '🇦🇺🇸', goal: '🇲🇨' },
        { encoding: 'UTF-16', width: 2, start: '🇲🇨', goal: '🇦' },
        { encoding: 'Grapheme', width: 1, start: '⚓', goal: '⚓🇺🇸' },
      ],
    },
    docks: [],
    routes: [],
  },
  {
    name: 'Spare hands',
    radio: 'The cook’s waving a pan. I think she wants the mechanic to take over.',
    reply: 'He’s got his wrench now. She can get back to the galley.',
    fact: 'A scalar-based gate can split an emoji sequence; the grapheme gate keeps its current cluster intact.',
    cable: {
      lines: [
        { encoding: 'UTF-8', width: 4, start: '👩‍🍳', goal: '👨‍🔧B' },
        { encoding: 'UTF-16', width: 3, start: '👨🔧', goal: '👩' },
        { encoding: 'Grapheme', width: 1, start: 'B', goal: '🍳' },
      ],
    },
    docks: [],
    routes: [],
  },
  {
    name: 'The reef bell',
    radio:
      'I can hear a bell under the radio chatter. The reef station wants its old call sign back.',
    reply: 'One clear note. They’ve got it.',
    fact: 'The grapheme gate can take E plus acute as one cluster and its NFC receiver composes them to É.',
    cable: {
      lines: [
        { encoding: 'UTF-8', width: 4, start: 'É🐟', goal: 'É' },
        { encoding: 'UTF-16', width: 2, form: 'NFD', start: 'E\u0301A', goal: '🐟A' },
        { encoding: 'Grapheme', width: 1, form: 'NFC', start: 'B', goal: 'BÉ' },
      ],
    },
    docks: [],
    routes: [],
  },
]
