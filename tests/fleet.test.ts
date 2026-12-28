import { describe, expect, it } from 'vitest'
import {
  fleetInitial,
  fleetMove,
  fleetSolved,
  fleetStages,
  order,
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

  it.each(fleetStages)('can reach the goal from every position in $name', ({ fleet }) => {
    const spec = fleet!
    validateFleet(spec)
    const initial = fleetInitial(spec)
    const boards = [initial]
    const paths = new Map([[JSON.stringify(initial), 0]])
    const previous: number[][] = [[]]
    for (const [index, board] of boards.entries()) {
      for (const from of board.keys()) {
        for (const to of board.keys()) {
          const result = fleetMove(spec, board, from, to)
          if ('error' in result) continue
          const key = JSON.stringify(result.board)
          if (!paths.has(key)) {
            paths.set(key, boards.length)
            boards.push(result.board)
            previous.push([])
          }
          previous[paths.get(key)!].push(index)
        }
      }
    }
    const goal = boards.findIndex((board) => fleetSolved(spec, board))
    expect(goal).toBeGreaterThan(0)
    const reachable = new Set([goal])
    for (const index of reachable) {
      for (const prior of previous[index]) reachable.add(prior)
    }
    expect(reachable.size).toBe(boards.length)
  })
})
