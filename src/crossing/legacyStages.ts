import type { Stage } from './rules.ts'

// Shipped board specifications, retained solely to verify historical completion records.
// No solution paths are stored here.
export const legacyStages: Record<string, { stage: Stage; minimum?: number }> = {
  Undertow: {
    stage: {
      name: 'Undertow',
      radio: '',
      reply: '',
      docks: [
        {
          x: 0,
          y: 0,
          start: 'Ậ',
          goal: 'Â',
        },
        {
          x: 0,
          y: 2,
          start: 'E',
          goal: 'Ệ',
        },
        {
          x: 0,
          y: 1,
          start: '',
          goal: '',
          kind: 'split',
        },
        {
          x: 1,
          y: 1,
          start: '',
          goal: '',
          kind: 'press',
        },
        {
          x: 2,
          y: 1,
          start: '',
          goal: '',
          kind: 'split',
        },
        {
          x: 2,
          y: 0,
          start: 'Ộ',
          goal: 'Ọ',
        },
        {
          x: 2,
          y: 2,
          start: '',
          goal: '',
          kind: 'press',
        },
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
  },
  'Dress ship': {
    stage: {
      name: 'Dress ship',
      radio: '',
      reply: '',
      bunting: {
        start: '🇺🇨🔧🧑🇦🇸‍🇲🇽',
        views: [
          {
            name: 'Deck',
            cut: 0,
            flags: [null, null, '🇺🇸', '🇲🇽'],
          },
          {
            name: 'Camera',
            cut: 3,
            unit: 'utf16',
            flags: ['🔧', '🇨🇦', null, '🇲🇽'],
          },
        ],
      },
      docks: [],
      routes: [],
    },
  },
  'Hull numbers': {
    stage: {
      name: 'Hull numbers',
      radio: '',
      reply: '',
      docks: [],
      routes: [],
      fleet: {
        piers: [
          {
            locale: 'en',
            capacity: 3,
            start: ['10', '11', '2'],
            goal: ['10', '2'],
            numeric: false,
          },
          {
            locale: 'en',
            capacity: 3,
            start: ['02'],
            goal: ['02', '11'],
            numeric: true,
          },
        ],
      },
    },
  },
  'The little dot': {
    stage: {
      name: 'The little dot',
      radio: '',
      reply: '',
      fleet: {
        stamps: ['lower'],
        piers: [
          {
            locale: 'tr',
            capacity: 3,
            start: ['a', 'I', 'ı'],
            goal: ['j'],
            numeric: false,
          },
          {
            locale: 'en',
            capacity: 3,
            start: ['j', 'k'],
            goal: ['a', 'i', 'k'],
            numeric: false,
          },
          {
            locale: 'arrival',
            capacity: 2,
            start: ['b'],
            goal: ['b', 'ı'],
            numeric: false,
          },
        ],
      },
      docks: [],
      routes: [],
    },
  },
  'Double Lock': {
    stage: {
      name: 'Double Lock',
      radio: '',
      reply: '',
      docks: [
        {
          x: 0,
          y: 0,
          start: 'Ậ',
          goal: 'Ậ',
        },
        {
          x: 0,
          y: 2,
          start: 'Ô',
          goal: 'Ệ',
        },
        {
          x: 0,
          y: 1,
          start: '',
          goal: '',
          kind: 'split',
        },
        {
          x: 1,
          y: 1,
          start: '',
          goal: '',
          kind: 'press',
        },
        {
          x: 2,
          y: 1,
          start: '',
          goal: '',
          kind: 'split',
        },
        {
          x: 2,
          y: 0,
          start: 'Ẹ',
          goal: 'O',
        },
        {
          x: 2,
          y: 2,
          start: '',
          goal: '',
          kind: 'press',
        },
      ],
      routes: [
        [0, 2, 'oneway'],
        [1, 2],
        [2, 3],
        [3, 4, 'swell'],
        [4, 5],
        [4, 6],
        [6, 5],
        [6, 3, 'swell'],
      ],
    },
    minimum: 21,
  },
  'One Free Berth': {
    stage: {
      name: 'One Free Berth',
      radio:
        'There is barely a free berth between these piers. The number order makes a difference.',
      reply: '',
      docks: [],
      routes: [],
      fleet: {
        piers: [
          {
            locale: 'en',
            capacity: 3,
            start: ['02', '10', '2'],
            goal: ['02', '2', '2A'],
          },
          {
            locale: 'en',
            capacity: 3,
            numeric: true,
            start: ['2A', '11'],
            goal: ['10', '010', '11'],
          },
          {
            locale: 'arrival',
            capacity: 1,
            start: ['010'],
            goal: [],
          },
        ],
      },
    },
    minimum: 7,
  },
  'Dotted Mooring': {
    stage: {
      name: 'Dotted Mooring',
      radio:
        'The Turkish and English registers disagree about the same names. Take care of the spare berth.',
      reply: '',
      docks: [],
      routes: [],
      fleet: {
        piers: [
          {
            locale: 'tr',
            capacity: 3,
            start: ['ı', 'I', 'i'],
            goal: ['a', 'i', 'İ'],
          },
          {
            locale: 'en',
            capacity: 3,
            start: ['İ', 'j'],
            goal: ['I', 'j'],
          },
          {
            locale: 'arrival',
            capacity: 1,
            start: ['a'],
            goal: ['ı'],
          },
        ],
      },
    },
    minimum: 9,
  },
  'The Bottleneck': {
    stage: {
      name: 'The Bottleneck',
      radio:
        'Overflow takes just one boat. A boat at the wrong head of the queue can close the whole passage.',
      reply: '',
      docks: [],
      routes: [],
      fleet: {
        piers: [
          {
            locale: 'en',
            capacity: 3,
            start: ['A', 'Å', 'Ä'],
            goal: ['A', 'Z'],
          },
          {
            locale: 'sv',
            capacity: 3,
            start: ['Z', 'Ö'],
            goal: ['B', 'Ä', 'Ö'],
          },
          {
            locale: 'arrival',
            capacity: 1,
            start: ['B'],
            goal: ['Å'],
          },
        ],
      },
    },
    minimum: 10,
  },
  'Dotted Ledger': {
    stage: {
      name: 'Dotted Ledger',
      radio:
        'Changing the case of I changes its position in the Turkish register. The spare berth is precious.',
      reply: '',
      docks: [],
      routes: [],
      fleet: {
        piers: [
          {
            locale: 'tr',
            capacity: 3,
            start: ['ı', 'I', 'j'],
            goal: ['ı', 'j'],
          },
          {
            locale: 'en',
            capacity: 3,
            start: ['a', 'k'],
            goal: ['a', 'i', 'k'],
          },
          {
            locale: 'arrival',
            capacity: 1,
            start: ['b'],
            goal: ['b'],
          },
        ],
        stamps: ['lower'],
      },
    },
    minimum: 9,
  },
  'The Last Register': {
    stage: {
      name: 'The Last Register',
      radio:
        'Two marks on the register still have to change. Make space before sending another boat.',
      reply: '',
      docks: [],
      routes: [],
      fleet: {
        piers: [
          {
            locale: 'en',
            capacity: 3,
            numeric: true,
            start: ['9', '11', '⑩'],
            goal: ['9', '010', '11'],
          },
          {
            locale: 'tr',
            capacity: 3,
            start: ['ı', 'I'],
            goal: ['10', 'ı', 'i'],
          },
          {
            locale: 'arrival',
            capacity: 2,
            start: ['010', '2'],
            goal: ['2'],
          },
        ],
        stamps: ['press', 'lower'],
      },
    },
    minimum: 9,
  },
  'Paper launch': {
    stage: {
      name: 'Paper launch',
      radio: '',
      reply: '',
      fleet: {
        stamps: ['press'],
        piers: [
          {
            locale: 'en',
            capacity: 3,
            start: ['3', '9', '⑩'],
            goal: ['11', '12'],
            numeric: true,
          },
          {
            locale: 'en',
            capacity: 3,
            start: ['11', '2'],
            goal: ['2', '3', '9'],
            numeric: false,
          },
          {
            locale: 'arrival',
            capacity: 2,
            start: ['12'],
            goal: ['10'],
            numeric: false,
          },
        ],
      },
      docks: [],
      routes: [],
    },
  },
  'Borrowed Lamp': {
    stage: {
      name: 'Borrowed Lamp',
      radio: 'One lamp looks right already. But it may need to move.',
      reply: 'Both sides are clear.',
      docks: [
        {
          x: 0,
          y: 0,
          start: 'Ậ',
          goal: 'Ạ',
        },
        {
          x: 0,
          y: 2,
          start: 'E',
          goal: 'E',
        },
        {
          x: 0,
          y: 1,
          start: '',
          goal: '',
          kind: 'split',
        },
        {
          x: 1,
          y: 1,
          start: '',
          goal: '',
          kind: 'press',
        },
        {
          x: 2,
          y: 1,
          start: '',
          goal: '',
          kind: 'split',
        },
        {
          x: 2,
          y: 0,
          start: 'Ọ',
          goal: 'Ộ',
        },
        {
          x: 2,
          y: 2,
          start: '',
          goal: '',
          kind: 'press',
        },
      ],
      routes: [
        [0, 2],
        [1, 2],
        [2, 3, 'oneway'],
        [3, 4, 'swell'],
        [4, 5],
        [4, 6],
        [6, 5],
        [6, 3, 'swell'],
      ],
    },
    minimum: 12,
  },
  'Narrow Passage': {
    stage: {
      name: 'Narrow Passage',
      radio: 'The current is running only one way along that branch. Mind the empty dock.',
      reply: 'All clear of the current.',
      docks: [
        {
          x: 0,
          y: 0,
          start: 'A',
          goal: '',
        },
        {
          x: 0,
          y: 2,
          start: '̂',
          goal: 'Ạ',
        },
        {
          x: 0,
          y: 1,
          start: '',
          goal: '',
          kind: 'press',
        },
        {
          x: 1,
          y: 0,
          start: '',
          goal: '',
          kind: 'split',
        },
        {
          x: 2,
          y: 0,
          start: 'Ọ',
          goal: 'E',
        },
        {
          x: 2,
          y: 2,
          start: 'E',
          goal: 'Ô',
        },
        {
          x: 1,
          y: 2,
          start: '',
          goal: '',
          kind: 'press',
        },
      ],
      routes: [
        [0, 2, 'oneway'],
        [1, 2],
        [2, 3, 'swell'],
        [3, 4],
        [3, 6],
        [6, 4],
        [6, 5],
        [6, 2, 'swell'],
      ],
    },
    minimum: 13,
  },
}

// A level can have more than one released board. Keep older proofs verifiable.
const additionalVersions: Record<string, { stage: Stage; minimum?: number }[]> = {
  'Double Lock': [
    {
      stage: {
        name: 'Double Lock',
        radio: 'Once the first lamp leaves, it cannot return. Both sides need its light.',
        reply: 'That was a difficult crossing.',
        docks: [
          {
            x: 0,
            y: 0,
            start: 'Ậ',
            goal: '',
          },
          {
            x: 0,
            y: 2,
            start: 'Ô',
            goal: 'Ẹ',
          },
          {
            x: 0,
            y: 1,
            start: '',
            goal: '',
            kind: 'split',
          },
          {
            x: 1,
            y: 1,
            start: '',
            goal: '',
            kind: 'press',
          },
          {
            x: 2,
            y: 1,
            start: '',
            goal: '',
            kind: 'split',
          },
          {
            x: 2,
            y: 0,
            start: 'Ẹ',
            goal: 'Ậ',
          },
          {
            x: 2,
            y: 2,
            start: '',
            goal: 'Ô',
            kind: 'press',
          },
        ],
        routes: [
          [0, 2, 'oneway'],
          [1, 2],
          [2, 3],
          [3, 4, 'swell'],
          [4, 5],
          [4, 6],
          [6, 5],
          [6, 3, 'swell'],
        ],
      },
      minimum: 28,
    },
  ],
}

export function legacyVersions(name: string) {
  const first = legacyStages[name]
  return [...(first ? [first] : []), ...(additionalVersions[name] ?? [])]
}
