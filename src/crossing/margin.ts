import type { Stage, Board } from './rules.ts'
import { unpack } from './fleet.ts'

export const margin: Stage = {
  name: 'The unlisted berth',
  radio: 'Nell: There is one last entry in the ledger. The clerk left it for you.',
  reply: 'The last entry is accounted for.',
  instruction: 'Change both names and berth every boat.',
  fact: 'The unlisted berth is safe. Leave the ledger where you found it.',
  docks: [],
  routes: [],
  fleet: {
    piers: [
      {
        locale: 'en',
        numeric: true,
        capacity: 3,
        start: ['9', '11', '⑩'],
        goal: ['9', '010', '11'],
      },
      { locale: 'tr', capacity: 3, start: ['ı', 'I'], goal: ['10', 'ı', 'i'] },
      { locale: 'arrival', capacity: 1, start: ['010'], goal: [] },
    ],
    stamps: ['press', 'lower'],
  },
}

export function unusualBerth(stage: Stage, board: Board) {
  return (
    stage.name === 'Twins on deck' &&
    unpack(board[0]).join('|') === 'ı|i|İ' &&
    unpack(board[1]).join('|') === 'I'
  )
}
