import type { Stage } from './rules.ts'
import { pier } from './fleet.ts'

export const registryStages: Stage[] = [
  {
    name: 'Paper launch',
    radio: 'The island clerk’s waving a sheet of paper at us. She wants her boats back in order.',
    reply: 'She’s stopped waving. I think we’ve got the right list.',
    instruction: 'Tap the stamp to see the new order. A boat can change its name anywhere in line.',
    fact: 'The compatibility press changes ⑩ to 10, which the number pier can compare with other decimal digit runs.',
    fleet: {
      stamps: ['press'],
      piers: [
        pier('en', 3, '3 9 ⑩', '11 12', true),
        pier('en', 3, '11 2', '2 3 9'),
        pier('arrival', 2, '12', '10'),
      ],
    },
    docks: [],
    routes: [],
  },
  {
    name: 'The little dot',
    radio: 'Looks like the clerk’s dropped her pen. There’s a dot of ink on the register.',
    reply: 'She’s drawn a little flag over it. I think she likes the new name.',
    fact: 'English lowercase turns I into i. At a Turkish pier that puts it after dotless ı.',
    fleet: {
      stamps: ['lower'],
      piers: [
        pier('tr', 3, 'a I ı', 'j'),
        pier('en', 3, 'j k', 'a i k'),
        pier('arrival', 2, 'b', 'b ı'),
      ],
    },
    docks: [],
    routes: [],
  },
  {
    name: 'Two ledgers',
    radio: 'She’s got two books open now. One for the numbers, one for the names.',
    reply: 'Both books shut. She’s putting the kettle on.',
    fact: 'The compatibility press turns ⑩ into 10; English lowercase turns I into i. At their piers these changes affect sorting.',
    fleet: {
      stamps: ['press', 'lower'],
      piers: [
        pier('en', 3, '9 11 ⑩', '10 010', true),
        pier('tr', 3, 'I ı', '11'),
        pier('arrival', 3, '010', 'ı 9 i'),
      ],
    },
    docks: [],
    routes: [],
  },
]
