import type { Stage } from './rules.ts'

// Additional expert stops reuse the normal mechanics; no answers are bundled.
export const expertStages: Record<string, Stage[]> = {
  Lights: [
    {
      name: 'Borrowed Lamp',
      radio: 'One lamp looks right already. But it may need to move.',
      reply: 'Both sides are clear.',
      docks: [
        {
          x: 0,
          y: 0,
          start: 'E',
          goal: 'E',
          kind: 'press',
        },
        {
          x: 1,
          y: 0,
          start: '',
          goal: '',
        },
        {
          x: 2,
          y: 0,
          start: '',
          goal: 'Â',
        },
        {
          x: 0,
          y: 1,
          start: 'Ậ',
          goal: '',
          kind: 'split',
        },
        {
          x: 1,
          y: 1,
          start: '̂',
          goal: '',
          kind: 'press',
        },
        {
          x: 2,
          y: 1,
          start: '',
          goal: 'Ộ',
        },
        {
          x: 1,
          y: 2,
          start: '',
          goal: '',
        },
        {
          x: 2,
          y: 2,
          start: 'O',
          goal: '',
          kind: 'split',
        },
      ],
      routes: [
        [0, 1],
        [0, 3, 'swell'],
        [1, 3],
        [3, 4, 'swell'],
        [4, 5],
        [1, 2, 'swell'],
        [2, 5, 'swell'],
        [5, 7],
        [5, 6],
        [6, 7, 'swell'],
      ],
    },
    {
      name: 'Narrow Passage',
      radio: 'The two channels run through rough water. Leave room to turn.',
      reply: 'All clear of the current.',
      docks: [
        {
          x: 0,
          y: 0,
          start: '̣',
          goal: '',
          kind: 'press',
        },
        {
          x: 1,
          y: 0,
          start: '',
          goal: '',
        },
        {
          x: 2,
          y: 0,
          start: 'Â',
          goal: 'Ệ',
          kind: 'press',
        },
        {
          x: 0,
          y: 1,
          start: 'E',
          goal: '',
          kind: 'split',
        },
        {
          x: 1,
          y: 1,
          start: '̂',
          goal: '',
          kind: 'split',
        },
        {
          x: 2,
          y: 1,
          start: 'Ọ',
          goal: 'Ô',
          kind: 'press',
        },
        {
          x: 0,
          y: 2,
          start: '',
          goal: '',
        },
        {
          x: 2,
          y: 2,
          start: '',
          goal: 'Ạ',
        },
      ],
      routes: [
        [0, 1],
        [1, 2, 'swell'],
        [0, 3],
        [1, 4],
        [2, 5],
        [3, 4],
        [4, 5, 'swell'],
        [3, 6],
        [5, 7, 'swell'],
      ],
    },
    {
      name: 'Double Lock',
      radio: 'Three lamps on the far bank, and the water is rough tonight.',
      reply: 'That was a difficult crossing.',
      docks: [
        {
          x: 0,
          y: 0,
          start: '',
          goal: 'Ê',
        },
        {
          x: 1,
          y: 0,
          start: '',
          goal: 'Ạ',
        },
        {
          x: 2,
          y: 0,
          start: '',
          goal: 'Ộ',
        },
        {
          x: 0,
          y: 1,
          start: '̣',
          goal: '',
          kind: 'split',
        },
        {
          x: 2,
          y: 1,
          start: 'O',
          goal: '',
        },
        {
          x: 0,
          y: 2,
          start: '̂',
          goal: '',
          kind: 'split',
        },
        {
          x: 1,
          y: 2,
          start: 'Ẹ',
          goal: '',
          kind: 'press',
        },
        {
          x: 2,
          y: 2,
          start: 'Â',
          goal: '',
          kind: 'press',
        },
      ],
      routes: [
        [0, 1, 'swell'],
        [1, 2, 'swell'],
        [0, 3, 'swell'],
        [2, 4],
        [3, 5],
        [5, 6],
        [6, 7, 'swell'],
        [7, 4, 'swell'],
        [3, 4],
      ],
    },
  ],
  Radio: [
    {
      name: 'Measured Echo',
      radio: 'Same call, different lengths. The receiver measures the signal before it changes it.',
      reply: 'The echo is gone.',
      docks: [],
      routes: [],
      cable: {
        lines: [
          {
            encoding: 'UTF-8',
            width: 2,
            start: 'É',
            goal: 'ÁE',
          },
          {
            encoding: 'UTF-16',
            width: 1,
            form: 'NFD',
            start: 'ÉA',
            goal: 'E',
          },
          {
            encoding: 'UTF-32',
            width: 2,
            form: 'NFC',
            start: 'B',
            goal: 'B́',
          },
        ],
      },
    },
    {
      name: 'Thin Channel',
      radio: 'The narrow receiver cannot take the fish. Leave room for the signal behind it.',
      reply: 'All three sets agree.',
      docks: [],
      routes: [],
      cable: {
        lines: [
          {
            encoding: 'UTF-8',
            width: 4,
            start: 'Aé灯',
            goal: '⚓灯',
          },
          {
            encoding: 'UTF-16',
            width: 1,
            start: '🐟C',
            goal: 'A',
          },
          {
            encoding: 'UTF-32',
            width: 2,
            start: '⚓',
            goal: 'C🐟é',
          },
        ],
      },
    },
    {
      name: 'Choked Signal',
      radio:
        'The big signals can block the little ones. Watch which receiver can take the head of each queue.',
      reply: 'Three clear channels.',
      docks: [],
      routes: [],
      cable: {
        lines: [
          {
            encoding: 'UTF-8',
            width: 3,
            start: 'AéB',
            goal: 'C',
          },
          {
            encoding: 'UTF-16',
            width: 1,
            start: '🐟',
            goal: 'A灯',
          },
          {
            encoding: 'UTF-32',
            width: 1,
            start: 'C灯',
            goal: 'Bé🐟',
          },
        ],
      },
    },
  ],
  Bunting: [
    {
      name: 'Three Watches',
      radio: 'Three pictures share the same rope. The bow has a different view.',
      reply: 'All three in their right places.',
      docks: [],
      routes: [],
      bunting: {
        start: '👩🔧👩🍳👩🎨‍‍‍',
        flagsOnly: false,
        views: [
          {
            name: 'Deck',
            cut: 0,
            flags: ['👩‍🎨', '👩‍🍳', '👩‍🔧'],
          },
          {
            name: 'Bow',
            cut: 1,
            flags: ['‍', '🎨', '👩‍🍳', '👩‍🔧'],
          },
        ],
      },
    },
    {
      name: 'Camera Blind',
      radio: 'The camera begins three stitches in, not three pieces. Both views must agree.',
      reply: 'The pictures are clear.',
      docks: [],
      routes: [],
      bunting: {
        start: '🇺🇸🇨🇦🇨🇦​🔧',
        flagsOnly: false,
        views: [
          {
            name: 'Deck',
            cut: 0,
            flags: ['​', '🔧', '🇨🇨', '🇦🇸', '🇦🇺'],
          },
          {
            name: 'Camera',
            cut: 3,
            unit: 'utf16',
            flags: ['🇨🇨', '🇦🇸', '🇦🇺'],
          },
        ],
      },
    },
    {
      name: 'Crossed Flags',
      radio:
        'Every whole flag has two letters. A flag lifted on one line changes the pairs on the other.',
      reply: 'Both lookouts agree.',
      docks: [],
      routes: [],
      bunting: {
        start: '🇺🇸🇨🇦🇩🇪🇧🇦🇦',
        flagsOnly: true,
        views: [
          {
            name: 'Deck',
            cut: 0,
            flags: ['🇦🇪', '🇨🇦', '🇺🇦', '🇸🇧', '🇩'],
          },
          {
            name: 'Bow',
            cut: 1,
            flags: ['🇪🇨', '🇦🇺', '🇦🇸', '🇧🇩'],
          },
        ],
      },
    },
  ],
  Signs: [
    {
      name: 'Broken Compass',
      radio: 'The two writing directions meet at the same sign. The numbers cannot be split.',
      reply: 'The sign reads clearly.',
      docks: [],
      routes: [],
      mirror: {
        kind: 'direction',
        source: 'א<AB12>בCל9•',
        dividers: [1, 4, 8],
        goal: 'AB12>א>Cבל9•',
      },
    },
    {
      name: 'Mixed Bearings',
      radio: 'Several hinges are already raised. Some will have to come down.',
      reply: 'That is the right bearing.',
      docks: [],
      routes: [],
      mirror: {
        kind: 'direction',
        source: 'Aא<בB12ג>C9•',
        dividers: [1, 3, 5, 8, 10],
        goal: 'Aאב>B12C9<ג•',
      },
    },
    {
      name: 'Two Windows',
      radio:
        'The same words must fit two different windows. A join that helps one can spoil the other.',
      reply: 'Both signs fit.',
      docks: [],
      routes: [],
      mirror: {
        kind: 'wrap',
        source: 'GO ON TO AN OLD INN BY THE BAY NOW',
        widths: [8, 12],
        joined: [2, 8, 15, 22, 30],
        goal: [
          ['GO ON TO', 'AN OLD', 'INN BY', 'THE BAY', 'NOW'],
          ['GO ON TO', 'AN OLD', 'INN BY', 'THE BAY NOW'],
        ],
      },
    },
  ],
  Print: [
    {
      name: 'Last Impression',
      radio: 'Only five impressions remain. The wrong case can consume the stamp needed later.',
      reply: 'The ticket is right.',
      docks: [],
      routes: [],
      print: {
        start: 'ＩIİΣß',
        goal: 'ıiIσSS',
        dies: [
          {
            kind: 'press',
            uses: 1,
          },
          {
            kind: 'lower',
            uses: 2,
          },
          {
            kind: 'turkish',
            uses: 1,
          },
          {
            kind: 'upper',
            uses: 1,
          },
        ],
      },
    },
    {
      name: 'Thin Brass',
      radio: 'The stamps will change the shape and length of the ticket. Each impression matters.',
      reply: 'Every letter in place.',
      docks: [],
      routes: [],
      print: {
        start: 'ＡßΣIⅡа',
        goal: 'aßΣILIA',
        dies: [
          {
            kind: 'press',
            uses: 2,
          },
          {
            kind: 'upper',
            uses: 1,
          },
          {
            kind: 'lower',
            uses: 2,
          },
          {
            kind: 'skeleton',
            uses: 1,
          },
        ],
      },
    },
    {
      name: 'Final Ink',
      radio: 'The ink is nearly gone. Read the preview carefully before spending a stamp.',
      reply: 'No more ink needed.',
      docks: [],
      routes: [],
      print: {
        start: 'İⅡIßΣК',
        goal: 'i̇ılIßΣĸ',
        dies: [
          {
            kind: 'press',
            uses: 1,
          },
          {
            kind: 'lower',
            uses: 2,
          },
          {
            kind: 'turkish',
            uses: 1,
          },
          {
            kind: 'skeleton',
            uses: 2,
          },
        ],
      },
    },
  ],
  Fleet: [
    {
      name: 'One Free Berth',
      radio:
        'There is barely a free berth between these piers. The number order makes a difference.',
      reply: 'The berths are in order.',
      docks: [],
      routes: [],
      fleet: {
        piers: [
          {
            locale: 'en',
            capacity: 3,
            start: ['010', '10'],
            goal: ['02', '2', '2A'],
          },
          {
            locale: 'en',
            capacity: 3,
            numeric: true,
            start: ['02', '2', '2A'],
            goal: ['10', '010'],
          },
          {
            locale: 'arrival',
            capacity: 1,
            start: ['11'],
            goal: ['11'],
          },
        ],
      },
    },
    {
      name: 'Dotted Mooring',
      radio:
        'The Turkish and English registers disagree about the same names. Take care of the spare berth.',
      reply: 'All the names agree.',
      docks: [],
      routes: [],
      fleet: {
        piers: [
          {
            locale: 'tr',
            capacity: 3,
            start: ['I', 'ı'],
            goal: ['I', 'İ'],
          },
          {
            locale: 'en',
            capacity: 3,
            start: ['a', 'i', 'İ'],
            goal: ['a', 'ı', 'j'],
          },
          {
            locale: 'arrival',
            capacity: 1,
            start: ['j'],
            goal: ['i'],
          },
        ],
      },
    },
    {
      name: 'The Bottleneck',
      radio:
        'Overflow takes just one boat. A boat at the wrong head of the queue can close the whole passage.',
      reply: 'The harbour is clear.',
      docks: [],
      routes: [],
      fleet: {
        piers: [
          {
            locale: 'en',
            capacity: 3,
            start: ['Ä', 'A', 'Å'],
            goal: ['Ä', 'Z'],
          },
          {
            locale: 'sv',
            capacity: 3,
            start: ['B', 'Z'],
            goal: ['A', 'Å', 'Ö'],
          },
          {
            locale: 'arrival',
            capacity: 1,
            start: ['Ö'],
            goal: ['B'],
          },
        ],
      },
    },
  ],
  Narrows: [
    {
      name: 'Broken Pennant',
      radio: 'The large gate takes a whole joined picture. The other gates can split it.',
      reply: 'The signal is whole.',
      docks: [],
      routes: [],
      cable: {
        lines: [
          {
            encoding: 'UTF-8',
            width: 4,
            start: '👩‍🔧',
            goal: '👩‍🍳',
          },
          {
            encoding: 'UTF-16',
            width: 2,
            start: '👩🍳',
            goal: '👩',
          },
          {
            encoding: 'Grapheme',
            width: 1,
            start: 'B',
            goal: 'B🔧',
          },
        ],
      },
    },
    {
      name: 'Measure Twice',
      radio:
        'One receiver splits, another presses. The gate counts the pieces before the receiver changes them.',
      reply: 'All the pieces arrived.',
      docks: [],
      routes: [],
      cable: {
        lines: [
          {
            encoding: 'UTF-8',
            width: 4,
            start: 'É',
            goal: 'É',
          },
          {
            encoding: 'UTF-16',
            width: 1,
            form: 'NFD',
            start: 'É',
            goal: 'Á',
          },
          {
            encoding: 'Grapheme',
            width: 1,
            form: 'NFC',
            start: 'A🐟',
            goal: 'E🐟',
          },
        ],
      },
    },
    {
      name: 'Flag Relay',
      radio:
        'Move regional letters without losing the pairs. The grapheme gate takes the flags together.',
      reply: 'The reef has its signals.',
      docks: [],
      routes: [],
      cable: {
        lines: [
          {
            encoding: 'UTF-8',
            width: 4,
            start: '🇦🇺🇸',
            goal: '🇸🇺',
          },
          {
            encoding: 'UTF-16',
            width: 2,
            start: '🇲🇨',
            goal: '🇨🇲',
          },
          {
            encoding: 'Grapheme',
            width: 1,
            start: 'A',
            goal: 'A🇦',
          },
        ],
      },
    },
  ],
  Registry: [
    {
      name: 'Number Ledger',
      radio:
        'There is one spare berth. Change the circled number when it can take its right place.',
      reply: 'The ledger balances.',
      docks: [],
      routes: [],
      fleet: {
        piers: [
          {
            locale: 'en',
            capacity: 3,
            numeric: true,
            start: ['3', '9', '⑩'],
            goal: ['3', '010', '10'],
          },
          {
            locale: 'en',
            capacity: 3,
            start: ['010', '11'],
            goal: ['2', '9'],
          },
          {
            locale: 'arrival',
            capacity: 1,
            start: ['2'],
            goal: ['11'],
          },
        ],
        stamps: ['press'],
      },
    },
    {
      name: 'Dotted Ledger',
      radio:
        'Changing the case of I changes its position in the Turkish register. The spare berth is precious.',
      reply: 'Every entry is correct.',
      docks: [],
      routes: [],
      fleet: {
        piers: [
          {
            locale: 'tr',
            capacity: 3,
            start: ['ä', 'å'],
            goal: ['ä', 'å'],
          },
          {
            locale: 'en',
            capacity: 3,
            start: ['a', 'b', 'I'],
            goal: ['a', 'i', 'ı'],
          },
          {
            locale: 'arrival',
            capacity: 1,
            start: ['ı'],
            goal: ['b'],
          },
        ],
        stamps: ['lower'],
      },
    },
    {
      name: 'The Last Register',
      radio:
        'Two marks on the register still have to change. Make space before sending another boat.',
      reply: 'Both registers agree.',
      docks: [],
      routes: [],
      fleet: {
        piers: [
          {
            locale: 'en',
            capacity: 3,
            numeric: true,
            start: ['9', '11', 'I'],
            goal: ['010', 'i'],
          },
          {
            locale: 'tr',
            capacity: 3,
            start: ['010', '⑩'],
            goal: ['11', '9', 'ı'],
          },
          {
            locale: 'arrival',
            capacity: 2,
            start: ['ı', '2'],
            goal: ['10', '2'],
          },
        ],
        stamps: ['press', 'lower'],
      },
    },
  ],
}
