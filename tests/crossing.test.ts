import { readFile } from 'node:fs/promises'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { available, save, voyage } from '../src/crossing/voyage.ts'
import { legacyStages, legacyVersions } from '../src/crossing/legacyStages.ts'
import initWasm from '../src/lib/wasm/pkg/unicodd_core.js'
import { chapters, storyChapters, stages } from '../src/crossing/stages.ts'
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
    { x: 0, y: 0, start: 'A\u0301' },
    { x: 1, y: 0, kind: 'press', start: 'E' },
    { x: 2, y: 0, kind: 'split', goal: 'E\u0301' },
    { x: 2, y: 1, goal: 'A' },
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
          { x: 0, y: 0, start: 'A' },
          { x: 1, y: 0, goal: 'A' },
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
      expect(storage.has('unicodd.crossing.v3')).toBe(true)
      storage.set('unicodd.crossing.v2', storage.get('unicodd.crossing.v3')!)
      storage.delete('unicodd.crossing.v3')
      const changed = [
        {
          ...lights,
          docks: [
            { x: 0, y: 0, start: 'E' },
            { x: 1, y: 0, goal: 'E' },
          ],
        },
        sign,
      ]
      const restored = voyage(changed, norm)
      const shifted = voyage([changed[0], lights, sign], norm)
      expect(shifted.current).toBe(2)
      expect(shifted.lastPlayed).toBe(2)
      expect(shifted.logs[2].proof).toEqual([[6, 0]])
      expect(restored.current).toBe(1)
      expect(restored.lastPlayed).toBe(1)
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
  it('uses chapter boundaries and counts only the required passages for bonus ports', () => {
    const { logs } = voyage(stages, norm, chapters)
    const port = (name: string) => chapters.find((item) => item.name === name)!
    const open = (name: string, index = 0) =>
      available(stages, logs, stages.indexOf(port(name).stops[index]), chapters)
    const earn = (name: string, count: number) => {
      for (const stop of port(name).stops.slice(0, count)) logs[stages.indexOf(stop)].proof = []
    }
    expect(open('Narrows')).toBe(false)
    expect(open('Registry')).toBe(false)
    earn('Lights', 3)
    earn('Radio', 3)
    earn('Bunting', 1)
    expect(open('Narrows')).toBe(false)
    earn('Bunting', 2)
    expect(open('Narrows')).toBe(true)
    expect(open('Narrows', 1)).toBe(false)
    earn('Narrows', 1)
    expect(open('Narrows', 1)).toBe(true)
    earn('Print', 2)
    earn('Fleet', 3)
    expect(open('Registry')).toBe(true)
    expect(available(stages, logs, stages.length, chapters)).toBe(false)
    earn('Fleet', port('Fleet').stops.length)
    expect(available(stages, logs, stages.length, chapters)).toBe(true)
  })

  it('stores the last real stop through the cover, without unlocking inaccessible stops', () => {
    const storage = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    })
    try {
      const fresh = voyage(stages, norm, chapters)
      expect(fresh.lastPlayed).toBe(-1)
      fresh.logs[0].proof = [[0, 1]]
      fresh.current = 1
      save(fresh, stages)
      const playing = voyage(stages, norm, chapters)
      expect(playing.lastPlayed).toBe(1)
      playing.current = -1
      save(playing, stages)
      const restored = voyage(stages, norm, chapters)
      expect(restored.current).toBe(-1)
      expect(restored.lastPlayed).toBe(1)
      restored.lastPlayed = 2 // Not unlocked until Crosswind is solved.
      save(restored, stages)
      expect(voyage(stages, norm, chapters).lastPlayed).toBe(-1)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('keeps verified historical completion without pretending it solves the redesigned board', () => {
    const storage = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    })
    try {
      const old = legacyStages['Hull numbers'].stage
      const revised = stages.find((stage) => stage.name === old.name)!
      // A previously released board's proof, not a solution to the current puzzle.
      const proof: [number, number][] = [
        [0, 1],
        [0, 1],
        [1, 0],
        [1, 0],
        [0, 1],
      ]
      const later = stages.find((stage) => stage.name === 'Double booking')!
      const previous = voyage([old, later], norm)
      previous.logs[0].proof = proof
      previous.current = 1
      save(previous, [old, later])
      const restored = voyage([revised, later], norm)
      expect(restored.current).toBe(1)
      expect(restored.logs[0].legacyProof).toEqual(proof)
      expect(restored.logs[0].proof).toBeUndefined()
      expect(restored.logs[0].frames).toEqual([initial(revised)])
      expect(available([revised, later], restored.logs, 1)).toBe(true)
      save(restored, [revised, later])
      expect(voyage([revised, later], norm).logs[0].legacyProof).toEqual(proof)
      restored.logs[0].legacyProof = [[99, 0]]
      save(restored, [revised, later])
      expect(voyage([revised, later], norm).logs[0].legacyProof).toBeUndefined()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('migrates original 47-stop saves without invalidating their verified proofs', () => {
    const storage = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key),
      setItem: (key: string, value: string) => storage.set(key, value),
    })
    try {
      const original = storyChapters.flatMap((chapter) => chapter.stops)
      expect(original).toHaveLength(47)
      expect(stages).toHaveLength(71)
      const previous = voyage(original, norm, storyChapters)
      const log = previous.logs[0]
      const result = move(original[0], log.frames[0], 0, 1, norm)
      if ('error' in result) throw new Error(result.error)
      log.steps.push([0, 1])
      log.frames.push(result.board)
      log.cursor = 1
      log.proof = [[0, 1]]
      previous.current = 1
      save(previous, original)
      const restored = voyage(stages, norm, chapters)
      expect(restored.current).toBe(1)
      expect(restored.logs[0].proof).toEqual([[0, 1]])
      expect(restored.logs.slice(47).every((entry) => !entry.proof)).toBe(true)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('unlocks expert stops independently after their original chapter, without gating Daybreak', () => {
    const { logs } = voyage(stages, norm, chapters)
    const normal = chapters.find((chapter) => chapter.name === 'Lights')!
    const expert = chapters.find((chapter) => chapter.expertOf === 'Lights')!
    const can = (stop: Stage) => available(stages, logs, stages.indexOf(stop), chapters)
    expect(expert.stops).toHaveLength(3)
    expect(can(expert.stops[0])).toBe(false)
    for (const stop of normal.stops) logs[stages.indexOf(stop)].proof = []
    expect(can(expert.stops[0])).toBe(true)
    expect(can(expert.stops[1])).toBe(false)
    logs[stages.indexOf(expert.stops[0])].proof = []
    expect(can(expert.stops[1])).toBe(true)
    for (const stop of chapters.find((chapter) => chapter.name === 'Fleet')!.stops)
      logs[stages.indexOf(stop)].proof = []
    expect(available(stages, logs, stages.length, chapters)).toBe(true)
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
    expect(board).toEqual(['A\u0301', 'E', '', ''])
    const pressed = move(stage, board, 0, 1, norm)
    expect(pressed).toEqual({ board: ['A', 'É', '', ''], piece: '\u0301' })
    expect(board).toEqual(initial(stage))
    const split = move(stage, ['A', 'É', '', ''], 1, 2, norm)
    expect(split).toEqual({ board: ['A', '', 'E\u0301', ''], piece: 'É' })
    expect(move(stage, ['A', '', 'E\u0301', ''], 2, 3, norm)).toEqual({
      board: ['A', '', 'E', '\u0301'],
      piece: '\u0301',
    })
  })

  it('rejects blocked departures and landings without changing cargo', () => {
    const board = ['A', '\u0301', '', 'b']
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
    expect(move(stage, ['\u0301', '\u0323', '', ''], 0, 1, norm)).toHaveProperty('error')
  })

  it('keeps the physical order on plain docks while Press and Split agree on both orders', () => {
    for (const base of ['A', 'E', 'O']) {
      const top = '\u0302'
      const bottom = '\u0323'
      const combined = norm(base + bottom + top, 'NFC')
      expect([...combined]).toHaveLength(1)
      for (const [first, second] of [
        [top, bottom],
        [bottom, top],
      ]) {
        const input = [second, norm(base + first, 'NFC'), '', '']
        expect(move(stage, input, 0, 1, norm)).toMatchObject({ board: ['', combined, '', ''] })
        expect(move(stage, ['', combined, '', ''], 1, 2, norm)).toMatchObject({
          board: ['', '', base + bottom + top, ''],
        })
        expect(move(stage, [base + first, second, '', ''], 1, 0, norm)).toMatchObject({
          board: [base + first + second, '', '', ''],
        })
      }
    }
  })

  it.each(chapters[0].stops.slice(1))('requires planning beyond two moves in $name', (level) => {
    let positions = [initial(level)]
    for (let depth = 1; depth <= 2; depth++) {
      const next = []
      for (const board of positions)
        for (const [a, b] of level.routes) {
          for (const [from, to] of [
            [a, b],
            [b, a],
          ]) {
            const result = move(level, board, from, to, norm)
            if ('error' in result) continue
            expect(solved(level, result.board, norm)).toBe(false)
            next.push(result.board)
          }
        }
      positions = next
    }
  })
  it.each([
    ['Undertow', 17],
    ['Borrowed Lamp', 23],
    ['Narrow Passage', 29],
    ['Double Lock', 43],
  ] as const)('uses every dock in an optimal crossing of %s', (name, minimum) => {
    const level = stages.find((item) => item.name === name)!
    const cache = new Map<string, string>()
    const fastNorm: Normalize = (value, form) => {
      const key = form + value
      if (!cache.has(key)) cache.set(key, norm(value, form))
      return cache.get(key)!
    }
    const nodes = [{ board: initial(level), depth: 0, docks: 0 }]
    const ids = new Map([[JSON.stringify(nodes[0].board), 0]])
    let reached = 0
    let best = Infinity
    for (const n of nodes) {
      if (n.depth > best) break
      if (solved(level, n.board, fastNorm)) {
        best = n.depth
        reached |= n.docks
        continue
      }
      if (n.depth >= best) continue
      for (const [a, b] of level.routes)
        for (const [from, to] of [
          [a, b],
          [b, a],
        ]) {
          const r = move(level, n.board, from, to, fastNorm)
          if ('error' in r) continue
          const key = JSON.stringify(r.board)
          const mask = n.docks | (1 << from) | (1 << to)
          const id = ids.get(key)
          if (id === undefined) {
            ids.set(key, nodes.length)
            nodes.push({ board: r.board, depth: n.depth + 1, docks: mask })
          } else if (nodes[id].depth === n.depth + 1) nodes[id].docks |= mask
        }
    }
    expect(best).toBe(minimum)
    expect(reached).toBe((1 << level.docks.length) - 1)
  })

  it('negates an arrow and distinguishes canonical equality from compatibility', () => {
    expect(move(stage, ['\u0338', '→', '', ''], 0, 1, norm)).toEqual({
      board: ['', '↛', '', ''],
      piece: '\u0338',
    })
    expect(matched('→\u0338', '↛', norm)).toBe(true)
    expect(matched('Ａ', 'A', norm)).toBe(false)
    expect(matched('a\u0301\u0308', 'a\u0308\u0301', norm)).toBe(false)
    expect(solved(stage, ['', '', 'E\u0301', 'A'], norm)).toBe(true)
    expect(solved(stage, ['x', '', 'é', 'a'], norm)).toBe(false)
    expect(solved(stage, ['', '', 'é'], norm)).toBe(false)
  })

  it('preserves historical board proofs through successive redesigns', () => {
    const storage = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    })
    function proofFor(level: Stage) {
      const cache = new Map<string, string>()
      const fast: Normalize = (value, form) => {
        const key = form + value
        if (!cache.has(key)) cache.set(key, norm(value, form))
        return cache.get(key)!
      }
      const queue: { board: string[]; parent: number; step?: [number, number] }[] = [
        { board: initial(level), parent: -1 },
      ]
      const seen = new Set([JSON.stringify(queue[0].board)])
      for (let i = 0; i < queue.length; i++) {
        const node = queue[i]
        if (solved(level, node.board, fast)) {
          const path: [number, number][] = []
          for (let j = i; queue[j].parent >= 0; j = queue[j].parent) path.push(queue[j].step!)
          return path.reverse()
        }
        const routes = level.cable
          ? [
              [0, 1],
              [0, 2],
              [1, 2],
            ]
          : level.routes
        for (const [a, b] of routes) {
          for (const [from, to] of [
            [a, b],
            [b, a],
          ]) {
            const result = move(level, node.board, from, to, fast)
            if ('error' in result) continue
            const key = JSON.stringify(result.board)
            if (seen.has(key)) continue
            seen.add(key)
            queue.push({ board: result.board, parent: i, step: [from, to] })
          }
        }
      }
      throw new Error('Historical board no longer solvable')
    }
    try {
      for (const name of [
        'Borrowed Lamp',
        'Narrow Passage',
        'Double Lock',
        'Weather report',
        'Long wave',
        'Wrong shore',
        'Double image',
        'Open channel',
        'Measured Echo',
        'Thin Channel',
        'Choked Signal',
      ]) {
        const current = stages.find((stage) => stage.name === name)!
        const versions = legacyVersions(name)
        expect(versions.length).toBe(name === 'Double Lock' ? 2 : 1)
        for (const version of versions) {
          storage.clear()
          const proof = proofFor(version.stage)
          if (version.minimum !== undefined) expect(proof.length).toBe(version.minimum)
          const old = voyage([version.stage], norm)
          old.current = 0
          old.logs[0].proof = proof
          save(old, [version.stage])
          const restored = voyage([current], norm)
          expect(restored.logs[0].legacyProof).toEqual(proof)
          expect(restored.logs[0].legacyMinimum).toBe(version.minimum)
          expect(restored.logs[0].frames).toEqual([initial(current)])
          expect(restored.logs[0].proof).toBeUndefined()
          save(restored, [current])
          const reopened = voyage([current], norm)
          expect(reopened.logs[0].legacyProof).toEqual(proof)
          expect(reopened.logs[0].legacyMinimum).toBe(version.minimum)
          reopened.logs[0].legacyProof = [[999, 0]]
          save(reopened, [current])
          expect(voyage([current], norm).logs[0].legacyProof).toBeUndefined()
        }
      }
    } finally {
      vi.unstubAllGlobals()
    }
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
