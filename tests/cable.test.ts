import { describe, expect, it } from 'vitest'
import { expertStages } from '../src/crossing/expertStages.ts'
import { narrowsStages } from '../src/crossing/narrows.ts'
import {
  cableInitial,
  cableMove,
  cableSolved,
  cableStages,
  packet,
  validateCable,
  type CableSpec,
} from '../src/crossing/cable.ts'

const spec = cableStages[0].cable!
const [utf8, utf16, utf32] = spec.lines

describe('Radio signals', () => {
  it.each([...cableStages, ...narrowsStages])(
    'conserves the signal inventory in $name',
    ({ cable }) => {
      validateCable(cable!)
      expect(cableSolved(cable!, cableInitial(cable!))).toBe(false)
    },
  )

  it.each([
    ['Weather report', 4],
    ['Long wave', 5],
    ['Wrong shore', 5],
    ['Double image', 4],
    ['Open channel', 6],
    ['Measured Echo', 7],
    ['Thin Channel', 9],
    ['Choked Signal', 9],
  ] as const)('keeps the revised %s puzzle small but multi-step', (name, minimum) => {
    const spec = [...cableStages, ...expertStages.Radio].find((s) => s.name === name)!.cable!
    const start = cableInitial(spec)
    const transforms = spec.lines.some((line) => line.form)
    expect(
      start.flatMap((s) => [...(transforms ? s.normalize('NFD') : s)]).length,
    ).toBeLessThanOrEqual(5)
    const queue = [{ board: start, depth: 0 }]
    const seen = new Set([JSON.stringify(start)])
    for (const { board, depth } of queue) {
      if (cableSolved(spec, board)) {
        expect(depth).toBe(minimum)
        return
      }
      for (const from of board.keys())
        for (const to of board.keys()) {
          const result = cableMove(spec, board, from, to)
          if ('error' in result) continue
          const key = JSON.stringify(result.board)
          if (seen.has(key)) continue
          seen.add(key)
          queue.push({ board: result.board, depth: depth + 1 })
        }
    }
    throw Error('No solution')
  })

  it('counts UTF-8 bytes, UTF-16 units and UTF-32 scalars', () => {
    const text = 'AÅ灯🐟'
    const widths = (gate: typeof utf8) => packet(text, gate).tiles.map((tile) => tile.units)
    expect(widths(utf8)).toEqual([1, 2, 3, 4])
    expect(widths(utf16)).toEqual([1, 1, 1, 2])
    expect(widths(utf32)).toEqual([1, 1, 1, 1])
  })

  it('stops at the first piece that does not fit, even when a later one would fit', () => {
    expect(packet('A🐟B', utf8)).toMatchObject({ prefix: 'A', rest: '🐟B' })
    expect(packet('A🐟B', utf16)).toMatchObject({ prefix: 'A', rest: '🐟B' })
    expect(packet('A🐟B', utf32)).toMatchObject({ prefix: 'A🐟', rest: 'B' })
    expect(packet('灯A🐟', utf8)).toMatchObject({ prefix: '灯A', rest: '🐟' })
    expect(packet('🐟A', utf16)).toMatchObject({ prefix: '🐟', rest: 'A' })
  })

  it('appends only the chosen prefix to the receiving queue without mutating its input', () => {
    const board = cableInitial(spec)
    expect(cableMove(spec, board, 0, 1)).toEqual({ board: ['🐟', 'BA', '⚓'], piece: 'A' })
    expect(cableMove(spec, board, 0, 2)).toEqual({ board: ['', 'B', '⚓A🐟'], piece: 'A🐟' })
    expect(board).toEqual(['A🐟', 'B', '⚓'])
  })

  it('measures before pressing or splitting the entire receiving queue', () => {
    const gates = cableStages[5].cable!
    expect(cableMove(gates, ['\u0301A🐟', 'E', 'B'], 0, 1)).toMatchObject({
      board: ['🐟', 'ÉA', 'B'],
    })
    expect(cableMove(gates, ['ÉAB', 'A', 'É'], 0, 2)).toMatchObject({
      board: ['B', 'A', 'E\u0301E\u0301A'],
    })
    expect(cableMove(gates, ['ÉAB', 'A', 'ÉÉ'], 0, 2)).toHaveProperty('error')
    expect(cableSolved(gates, ['B', 'AE\u0301', '🐟⚓'])).toBe(false)
  })

  it('rejects invalid endpoints, full queues and ill-formed signals', () => {
    const board = ['A', 'ABCDEF', '']
    for (const [from, to] of [
      [0, 0],
      [0, 1],
      [2, 1],
      [-1, 0],
      [0, 3],
      [0.5, 2],
    ]) {
      expect(cableMove(spec, board, from, to)).toHaveProperty('error')
    }
    expect(() => packet('A\ud800', utf8)).toThrow()
    expect(() => cableMove(spec, ['A', '\udc00', 'B'], 0, 1)).toThrow()
    expect(() => validateCable({ lines: [utf8, utf16, { ...utf32, goal: 'X' }] })).toThrow()
  })

  it('re-pairs regional indicators and keeps an emoji or accent together at the reef gate', () => {
    const gate = narrowsStages[0].cable!.lines[2]
    expect(packet('🇦🇺🇸', gate)).toMatchObject({ prefix: '🇦🇺', rest: '🇸' })
    expect(packet('🇺🇸', gate)).toMatchObject({ prefix: '🇺🇸', rest: '' })
    expect(packet('👨‍🔧B', gate)).toMatchObject({ prefix: '👨‍🔧', rest: 'B' })
    expect(packet('E\u0301A', gate)).toMatchObject({ prefix: 'E\u0301', rest: 'A' })
    expect(packet('E\u0301A', utf8)).toMatchObject({ prefix: 'E\u0301A', rest: '' })
    const reef = narrowsStages[2].cable!
    expect(cableMove(reef, ['E\u0301A', '🐟', ''], 0, 2)).toMatchObject({
      board: ['A', '🐟', 'É'],
    })
    expect(() => validateCable({ lines: [utf8, utf16, { ...gate, width: 2 }] })).toThrow()
  })

  it.each([...cableStages.slice(1), ...narrowsStages])(
    'requires at least three committed transmissions in $name',
    ({ cable }) => {
      const rig = cable as CableSpec
      let boards = [cableInitial(rig)]
      for (let depth = 0; depth <= 2; depth++) {
        const next: string[][] = []
        for (const board of boards) {
          expect(cableSolved(rig, board)).toBe(false)
          for (const from of board.keys()) {
            for (const to of board.keys()) {
              const result = cableMove(rig, board, from, to)
              if ('board' in result) next.push(result.board)
            }
          }
        }
        boards = next
      }
    },
  )
})
