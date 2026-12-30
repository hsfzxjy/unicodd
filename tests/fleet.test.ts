import { describe, expect, it } from 'vitest'
import { registryStages } from '../src/crossing/registry.ts'
import {
  fleetInitial,
  fleetMove,
  fleetSolved,
  fleetStages,
  fleetStamps,
  order,
  stampOffset,
  stampAction,
  unpack,
  validateFleet,
  type FleetSpec,
  type Pier,
} from '../src/crossing/fleet.ts'

const example: FleetSpec = {
  piers: [
    { locale: 'en', capacity: 3, start: ['Å', 'Z'], goal: ['Z'] },
    { locale: 'sv', capacity: 3, start: ['A'], goal: ['A', 'Å'] },
  ],
}

function ranks(locale: Pier['locale'], boats: string[], numeric = false) {
  const pier = { locale, numeric, capacity: boats.length, start: boats, goal: [] }
  return order({ piers: [pier] }, pier)
    .map(({ boat, sign }) => sign + boat)
    .join('')
}

describe('Fleet', () => {
  it('uses the language of the destination to place an arriving boat', () => {
    const board = fleetInitial(example)
    const result = fleetMove(example, board, 0, 1)
    expect(result).toHaveProperty('piece', 'Å')
    if ('error' in result) throw new Error(result.error)
    expect(result.board.map(unpack)).toEqual([['Z'], ['A', 'Å']])
    expect(board.map(unpack)).toEqual([['Å', 'Z'], ['A']])
    expect(fleetSolved(example, result.board)).toBe(true)
    const returned = fleetMove(example, result.board, 1, 0)
    if ('error' in returned) throw new Error(returned.error)
    expect(returned.board.map(unpack)).toEqual([['A', 'Z'], ['Å']])
  })

  it('keeps new ties behind earlier boats, retaining their exact spelling', () => {
    const spec: FleetSpec = {
      piers: [
        {
          locale: 'en',
          numeric: true,
          capacity: 3,
          start: ['A02', 'A10'],
          goal: ['A02', 'Å2', 'A10'],
        },
        { locale: 'arrival', capacity: 1, start: ['Å2'], goal: [] },
      ],
    }
    const board = fleetInitial(spec)
    const result = fleetMove(spec, board, 1, 0)
    if ('error' in result) throw new Error(result.error)
    expect(result.board.map(unpack)).toEqual([['A02', 'Å2', 'A10'], []])
    expect(fleetSolved(spec, result.board)).toBe(true)
    expect(fleetSolved(spec, ['Å2\u001fA02\u001fA10', ''])).toBe(false)
    expect(fleetMove(spec, result.board, 1, 0)).toHaveProperty('error')
    expect(fleetMove(spec, board, 0, 1)).toHaveProperty('error')
    expect(fleetMove(spec, board, 0, 0)).toHaveProperty('error')
    expect(fleetMove(spec, board, 0, -1)).toHaveProperty('error')
  })

  it('shows the same ties and order as the destination, including numeric runs', () => {
    expect(ranks('sv', ['Ä', 'Z', 'Å', 'A', 'Ö'])).toBe('A<Z<Å<Ä<Ö')
    expect(ranks('en', ['Å', 'Z', 'A', 'Ä'])).toBe('Å=A=Ä<Z')
    expect(ranks('de', ['Ö', 'Z', 'Ä', 'A'])).toBe('Ä=A<Ö<Z')
    expect(ranks('tr', ['İ', 'I', 'ı', 'i'])).toBe('I=ı<İ=i')
    expect(ranks('en', ['2', '02', '10'])).toBe('02<10<2')
    expect(ranks('en', ['2', '02', '10'], true)).toBe('2=02<10')
  })

  it('rejects duplicate, missing, unsorted and over-capacity inventories', () => {
    validateFleet(example)
    for (const patch of [
      { start: ['Z', 'Å'] },
      { start: ['Å', 'Å'] },
      { start: ['Å', 'Z', 'A', 'B'] },
      { goal: ['Å'] },
      { start: ['\u001f', 'Z'] },
    ]) {
      expect(() =>
        validateFleet({ piers: [{ ...example.piers[0], ...patch }, example.piers[1]] }),
      ).toThrow()
    }
  })

  it('lets a stamp move a non-leading boat ahead of other names in the numeric queue', () => {
    const spec = fleetStages.find((stage) => stage.fleet?.press)!.fleet!
    const board = fleetInitial(spec)
    const result = fleetMove(spec, board, stampOffset, 2)
    if ('error' in result) throw new Error(result.error)
    expect(unpack(result.board[0])).toEqual(['2', '8', '10'])
    expect(fleetMove(spec, result.board, stampOffset, 2)).toHaveProperty('error')
    expect(fleetMove(spec, board, stampOffset, 0)).toHaveProperty('error')
    expect(fleetMove(spec, board, stampOffset, 3)).toHaveProperty('error')
    const queue = ['12\u001f⑩', '11\u001f8', '02\u001f2']
    const changed = fleetMove(spec, queue, stampOffset, 1)
    if ('error' in changed) throw new Error(changed.error)
    expect(unpack(changed.board[0])).toEqual(['10', '12'])
    expect(unpack(queue[0])).toEqual(['12', '⑩'])
    expect(fleetMove(spec, changed.board, 0, 1)).toHaveProperty('piece', '10')
  })

  it('uses the selected die and the local pier order when changing a name', () => {
    const spec = registryStages[2].fleet!
    const board = fleetInitial(spec)
    const lower = stampAction(spec, 1, 1)
    const press = stampAction(spec, 0, 0)
    expect(fleetMove(spec, board, lower, 0)).toMatchObject({ piece: 'i' })
    const first = fleetMove(spec, board, lower, 0)
    if ('error' in first) throw new Error(first.error)
    expect(unpack(first.board[1])).toEqual(['ı', 'i'])
    expect(fleetMove(spec, first.board, lower, 1)).toHaveProperty('error')
    expect(fleetMove(spec, board, press, 0)).toHaveProperty('error')
    expect(fleetMove(spec, board, press, 2)).toMatchObject({ piece: '10' })
    expect(fleetMove(spec, board, stampAction(spec, 2, 0), 0)).toHaveProperty('error')
    expect(board).toEqual(fleetInitial(spec))
  })

  it.each([...fleetStages, ...registryStages])(
    'has a valid solution and checks recoverability in $name',
    ({ fleet }) => {
      const spec = fleet!
      validateFleet(spec)
      const initial = fleetInitial(spec)
      const boards = [initial]
      const paths = new Map([[JSON.stringify(initial), 0]])
      const previous: number[][] = [[]]
      const depth = [0]
      for (const [index, board] of boards.entries()) {
        const actions = spec.piers.flatMap((_, from) => [
          ...spec.piers.map((_, to) => [from, to]),
          ...fleetStamps(spec).flatMap((_, die) =>
            unpack(board[from]).map((_, slot) => [stampAction(spec, die, from), slot]),
          ),
        ])
        for (const [from, to] of actions) {
          const result = fleetMove(spec, board, from, to)
          if ('error' in result) continue
          const key = JSON.stringify(result.board)
          if (!paths.has(key)) {
            paths.set(key, boards.length)
            boards.push(result.board)
            previous.push([])
            depth.push(depth[index] + 1)
          }
          previous[paths.get(key)!].push(index)
        }
      }
      const goal = boards.findIndex((board) => fleetSolved(spec, board))
      expect(goal).toBeGreaterThan(0)
      if (spec !== fleetStages[0].fleet) expect(depth[goal]).toBeGreaterThanOrEqual(3)
      if (spec === registryStages[2].fleet) {
        expect(depth[goal]).toBe(9)
        const afterBothStamps = fleetMove(spec, initial, stampAction(spec, 0, 0), 2)
        if ('error' in afterBothStamps) throw new Error(afterBothStamps.error)
        const early = fleetMove(spec, afterBothStamps.board, stampAction(spec, 1, 1), 0)
        if ('error' in early) throw new Error(early.error)
        const earlyId = paths.get(JSON.stringify(early.board))
        const shortest = new Set([goal])
        for (const index of shortest) {
          for (const prior of previous[index]) {
            if (depth[prior] + 1 === depth[index]) shortest.add(prior)
          }
        }
        expect(earlyId).toBeDefined()
        expect(shortest.has(earlyId!)).toBe(false)
        // All shortest paths include a transfer before the second stamp and after it.
        for (const prior of previous[goal]) {
          if (depth[prior] + 1 === depth[goal]) expect(boards[prior].join('')).not.toMatch(/[I⑩]/u)
        }
      }
      const reachable = new Set([goal])
      for (const index of reachable) {
        for (const prior of previous[index]) reachable.add(prior)
      }
      if (spec === registryStages[1].fleet) {
        expect(depth[goal]).toBeGreaterThanOrEqual(7)
        expect(reachable.size).toBeLessThan(boards.length)
      } else expect(reachable.size).toBe(boards.length)
    },
  )
})
