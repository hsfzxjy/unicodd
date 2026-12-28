import { readFile } from 'node:fs/promises'
import { beforeAll, describe, expect, it } from 'vitest'
import init from '../src/lib/wasm/pkg/unicodd_core.js'
import {
  printInitial,
  printMove,
  printSolved,
  printStages,
  stamp,
  validatePrint,
  type PrintSpec,
} from '../src/crossing/print.ts'

beforeAll(async () => {
  await init({
    module_or_path: await readFile(
      new URL('../src/lib/wasm/pkg/unicodd_core_bg.wasm', import.meta.url),
    ),
  })
})

const ticket: PrintSpec = {
  start: '😀ﬃΣ',
  goal: '😀ffiΣ',
  dies: [
    { kind: 'press', uses: 1 },
    { kind: 'lower', uses: 1 },
  ],
}

describe('Print', () => {
  it('uses the entire selected span as the casing context', () => {
    expect(stamp('upper', 'ß')).toBe('SS')
    expect(stamp('lower', 'Σ')).toBe('σ')
    expect(stamp('lower', 'ΟΣ')).toBe('ος')
    expect(stamp('lower', 'ΟΣΟ')).toBe('οσο')
    expect(stamp('lower', 'İI')).toBe('i\u0307i')
    expect(stamp('turkish', 'İI')).toBe('iı')
  })

  it('uses the pinned Unicode engine for folding and skeletons', () => {
    expect(stamp('caseFold', 'Σςß')).toBe('σσss')
    expect(stamp('skeleton', 'Аm\u200b')).toBe('Arn')
    expect(stamp('skeleton', '\u200b')).toBe('')
    expect(stamp('skeleton', 'K')).toBe('K')
    expect(() => stamp('skeleton', '\ud800')).toThrow()
  })

  it('counts scalars, retains the rest of the ticket, and spends only a successful stamp', () => {
    const board = printInitial(ticket)
    const result = printMove(ticket, board, 3, 0)
    expect(result).toEqual({ board: ['😀ffiΣ', '0', '1'], piece: 'ffi' })
    expect(board).toEqual(['😀ﬃΣ', '1', '1'])
    if ('error' in result) throw new Error(result.error)
    expect(printSolved(ticket, result.board)).toBe(true)
    expect(printMove(ticket, result.board, 0, 0)).toHaveProperty('error')
    expect(printMove(ticket, board, 0, 0)).toHaveProperty('error')
    expect(printMove(ticket, board, 8, 0)).toHaveProperty('error')
    expect(printMove(ticket, board, -1, 0)).toHaveProperty('error')
    expect(printMove(ticket, board, 3, -1)).toHaveProperty('error')
    expect(printMove(ticket, ['abcdefgﬃ', '1', '1'], 21, 0)).toHaveProperty('error')
  })

  it('checks exact strings even when they are canonically equivalent', () => {
    expect(printSolved({ ...ticket, goal: 'é' }, ['e\u0301', '0', '1'])).toBe(false)
    expect(printSolved({ ...ticket, goal: 'A' }, ['А', '0', '1'])).toBe(false)
    expect(printSolved({ ...ticket, goal: 'A' }, ['A\u200b', '0', '1'])).toBe(false)
  })

  it('validates ticket lengths, raw text and available stamps', () => {
    validatePrint(ticket)
    for (const patch of [
      { start: '\ud800' },
      { goal: 'abcdefghi' },
      { goal: ticket.start },
      { dies: [] },
      { dies: [ticket.dies[0], ticket.dies[0]] },
      { dies: [{ kind: 'lower', uses: -1 }] },
    ]) {
      expect(() => validatePrint({ ...ticket, ...patch } as PrintSpec)).toThrow()
    }
  })

  it.each(printStages)('has a reachable print in $name', ({ print }) => {
    const spec = print!
    validatePrint(spec)
    const initial = printInitial(spec)
    const queue = [{ board: initial, depth: 0 }]
    const seen = new Set([JSON.stringify(initial)])
    for (const { board, depth } of queue) {
      if (printSolved(spec, board)) {
        if (spec !== printStages[0].print) expect(depth).toBeGreaterThanOrEqual(3)
        return
      }
      for (let from = 0; from < [...board[0]].length * 3; from++) {
        for (const to of spec.dies.keys()) {
          const result = printMove(spec, board, from, to)
          if ('error' in result) continue
          const key = JSON.stringify(result.board)
          if (seen.has(key)) continue
          seen.add(key)
          queue.push({ board: result.board, depth: depth + 1 })
        }
      }
    }
    throw new Error('Unreachable ticket')
  })
})
