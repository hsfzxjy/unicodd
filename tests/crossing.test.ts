import { readFile } from 'node:fs/promises'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { save, voyage } from '../src/crossing/voyage.ts'
import initWasm from '../src/lib/wasm/pkg/unicodd_core.js'
import { stages } from '../src/crossing/stages.ts'
import {
  cargo,
  initial,
  isMark,
  loadNormalizer,
  matched,
  move,
  solved,
  validateStage,
  type Normalize,
  type Stage,
} from '../src/crossing/rules.ts'

let norm: Normalize
beforeAll(async () => {
  const wasm = await readFile(new URL('../src/lib/wasm/pkg/unicodd_core_bg.wasm', import.meta.url))
  await initWasm({ module_or_path: wasm })
  norm = await loadNormalizer()
})

const stage: Stage = {
  name: 'Test',
  radio: '',
  reply: '',
  docks: [
    { x: 0, y: 0, start: 'a\u0301' },
    { x: 1, y: 0, kind: 'press', start: 'e' },
    { x: 2, y: 0, kind: 'split', goal: 'é' },
    { x: 2, y: 1, goal: 'a' },
  ],
  routes: [
    [0, 1],
    [1, 2, 'swell'],
    [2, 3, 'oneway'],
  ],
}

describe('The Night Crossing', () => {
  it('retains a verified chapter and its current position after another board changes', () => {
    const storage = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key),
      setItem: (key: string, value: string) => storage.set(key, value),
    })
    try {
      const lights: Stage = {
        ...stage,
        docks: [
          { x: 0, y: 0, start: 'X' },
          { x: 1, y: 0, goal: 'X' },
        ],
        routes: [[0, 1]],
      }
      const sign: Stage = {
        ...stage,
        docks: [],
        routes: [],
        mirror: {
          kind: 'wrap',
          source: 'ON THE SEA',
          widths: [7, 10],
          goal: [['ON', 'THE SEA'], ['ON THE SEA']],
        },
      }
      const original = [lights, sign]
      const saved = voyage(original, norm)
      saved.current = 1
      saved.logs[0].proof = [[0, 1]]
      saved.logs[1].steps = [[6, 0]]
      saved.logs[1].cursor = 1
      saved.logs[1].proof = [[6, 0]]
      save(saved, original)
      const changed = [
        {
          ...lights,
          docks: [
            { x: 0, y: 0, start: 'Z' },
            { x: 1, y: 0, goal: 'Z' },
          ],
        },
        sign,
      ]
      const restored = voyage(changed, norm)
      expect(restored.current).toBe(1)
      expect(restored.logs[0].proof).toBeUndefined()
      expect(restored.logs[1].frames[1]).toEqual(['ON THE\u00a0SEA'])
      expect(restored.logs[1].proof).toEqual([[6, 0]])
      saved.logs[1].proof = [
        [6, 0],
        [999, 0],
      ]
      save(saved, original)
      expect(voyage(changed, norm).logs[1].proof).toBeUndefined()
    } finally {
      vi.unstubAllGlobals()
    }
  })
  it.each(stages)('validates the starting and target inventory of $name', (stage) => {
    validateStage(stage, norm)
    expect(solved(stage, initial(stage), norm)).toBe(false)
  })

  it('uses the last scalar and preserves supplementary characters', () => {
    expect(cargo('')).toBe('')
    expect(cargo('a🧪')).toBe('🧪')
    expect(cargo('a\u0301')).toBe('\u0301')
    expect(isMark('\u0301')).toBe(true)
    expect(isMark('é')).toBe(false)
    expect(isMark('a\u0301')).toBe(false)
    expect(move(stage, ['a🧪', '', '', ''], 0, 1, norm)).toEqual({
      board: ['a', '🧪', '', ''],
      piece: '🧪',
    })
  })

  it('checks malformed UTF-16 before encoding to WASM', () => {
    expect(() => norm('🧪\ud800', 'NFC')).toThrow('offset 2')
    expect(() => norm('\udc00', 'NFD')).toThrow('offset 0')
    expect(norm('a\u0301', 'NFC')).toBe('á')
  })

  it('presses on arrival, crosses whole, then splits without changing the prior board', () => {
    const board = initial(stage)
    expect(board).toEqual(['a\u0301', 'e', '', ''])
    const pressed = move(stage, board, 0, 1, norm)
    expect(pressed).toEqual({ board: ['a', 'é', '', ''], piece: '\u0301' })
    expect(board).toEqual(initial(stage))
    const split = move(stage, ['a', 'é', '', ''], 1, 2, norm)
    expect(split).toEqual({ board: ['a', '', 'e\u0301', ''], piece: 'é' })
    expect(move(stage, ['a', '', 'e\u0301', ''], 2, 3, norm)).toEqual({
      board: ['a', '', 'e', '\u0301'],
      piece: '\u0301',
    })
  })

  it('rejects blocked departures and landings without changing cargo', () => {
    const board = ['a', '\u0301', '', 'b']
    const before = board.slice()
    for (const [from, to] of [
      [0, 2],
      [0, 1],
      [1, 2],
      [3, 2],
      [2, 3],
      [0, 0],
    ]) {
      expect(move(stage, board, from, to, norm)).toHaveProperty('error')
    }
    expect(board).toEqual(before)
    expect(move(stage, ['\u0301', 'ấ', '', ''], 0, 1, norm)).toHaveProperty('error')
    expect(move(stage, ['\u0301', '\u0323', '', ''], 0, 1, norm)).toEqual({
      board: ['', '\u0323\u0301', '', ''],
      piece: '\u0301',
    })
  })

  it('preserves order on plain docks and respects partial composition on the press', () => {
    const board = ['a\u0301', '\u0323', '', '']
    expect(move(stage, board, 1, 0, norm)).toEqual({
      board: ['a\u0301\u0323', '', '', ''],
      piece: '\u0323',
    })
    expect(move(stage, ['\u0323', 'á', '', ''], 0, 1, norm)).toEqual({
      board: ['', 'ạ\u0301', '', ''],
      piece: '\u0323',
    })
    expect(move(stage, ['\u0301', 'a\u0308', '', ''], 0, 1, norm)).toEqual({
      board: ['', 'ä\u0301', '', ''],
      piece: '\u0301',
    })
  })

  it('can lift a freed accent after a press reorders and recomposes the base', () => {
    const pressed = move(stage, ['\u0323', 'é', '', ''], 0, 1, norm)
    if ('error' in pressed) throw new Error(pressed.error)
    expect(pressed.board[1]).toBe('ẹ\u0301')
    expect(move(stage, pressed.board, 1, 0, norm)).toEqual({
      board: ['\u0301', 'ẹ', '', ''],
      piece: '\u0301',
    })
  })

  it('negates an arrow and distinguishes canonical equality from compatibility', () => {
    expect(move(stage, ['\u0338', '→', '', ''], 0, 1, norm)).toEqual({
      board: ['', '↛', '', ''],
      piece: '\u0338',
    })
    expect(matched('→\u0338', '↛', norm)).toBe(true)
    expect(matched('Ａ', 'A', norm)).toBe(false)
    expect(matched('a\u0301\u0308', 'a\u0308\u0301', norm)).toBe(false)
    expect(solved(stage, ['', '', 'e\u0301', 'a'], norm)).toBe(true)
    expect(solved(stage, ['x', '', 'é', 'a'], norm)).toBe(false)
    expect(solved(stage, ['', '', 'é'], norm)).toBe(false)
  })

  it('validates authored inventory, stack capacity and routes', () => {
    validateStage(stage, norm)
    for (const start of ['\ud800', 'abc', 'a\u0301\u0301\u0301', 'x']) {
      const docks = [{ ...stage.docks[0], start }, ...stage.docks.slice(1)]
      expect(() => validateStage({ ...stage, docks }, norm)).toThrow()
    }
    for (const routes of [
      [[0, 0]],
      [[0, 5]],
      [
        [0, 1],
        [1, 0],
      ],
    ] as Stage['routes'][]) {
      expect(() => validateStage({ ...stage, routes }, norm)).toThrow()
    }
  })
})
