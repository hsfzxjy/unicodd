import { describe, expect, it } from 'vitest'
import {
  mirrorInitial,
  mirrorMove,
  mirrorSolved,
  mirrorStages,
  panels,
  proof,
  validateMirror,
  wrap,
  type MirrorSpec,
} from '../src/crossing/mirror.ts'

describe('Signs', () => {
  it('mirrors the neutral arrow and preserves the source and end dot', () => {
    const source = 'X<אב•'
    expect(proof(source, [])).toBe('X<בא•')
    expect(proof(source, ['1', '4'])).toBe('Xבא>•')
    expect(proof(source, ['1'])).toBe('X•בא>')
    expect(panels(source, ['1'])[1]).toMatchObject({
      direction: 'rtl',
      first: 2,
      glyphs: [
        { index: 4, glyph: '•' },
        { index: 3, glyph: 'ב' },
        { index: 2, glyph: 'א' },
        { index: 1, glyph: '>' },
      ],
    })
  })

  it('keeps digits together and restores the original arrangement on removal', () => {
    const spec: MirrorSpec = { kind: 'direction', source: 'X<אב12', goal: 'X12בא>' }
    const state = mirrorInitial(spec)
    const first = mirrorMove(spec, state, 1, 0)
    if ('error' in first) throw new Error(first.error)
    expect(state).toEqual([])
    expect(mirrorSolved(spec, first.board)).toBe(true)
    expect(mirrorMove(spec, first.board, 5, 0)).toHaveProperty('error')
    expect(mirrorMove(spec, first.board, 1, 0)).toMatchObject({ board: [] })
    expect(mirrorMove(spec, first.board, 3, 15)).toHaveProperty('error')
  })

  it.each(mirrorStages)('checks the shortest route for $name', ({ mirror, name }) => {
    const spec = mirror!
    validateMirror(spec)
    const first = mirrorInitial(spec)
    const seen = new Set([JSON.stringify(first)])
    const queue = [{ board: first, depth: 0 }]
    let shortest = Infinity
    for (const { board, depth } of queue) {
      if (mirrorSolved(spec, board)) {
        shortest = depth
        break
      }
      for (let gap = 1; gap < spec.source.length; gap++) {
        const move = mirrorMove(spec, board, gap, 0)
        if ('error' in move || seen.has(JSON.stringify(move.board))) continue
        seen.add(JSON.stringify(move.board))
        queue.push({ board: move.board, depth: depth + 1 })
      }
    }
    expect(shortest).toBeLessThan(Infinity)
    expect(shortest).toBeGreaterThanOrEqual(name === 'The other way' ? 1 : 3)
  })

  it('wraps on ordinary spaces and preserves a protected gap at both widths', () => {
    const text = 'ON THE\u00a0SEA'
    expect(wrap(text, 7)).toEqual(['ON', 'THE SEA'])
    expect(wrap(text, 10)).toEqual(['ON THE SEA'])
    const spec: MirrorSpec = {
      kind: 'wrap',
      source: 'ON THE SEA',
      widths: [7, 10],
      goal: [['ON', 'THE SEA'], ['ON THE SEA']],
    }
    expect(mirrorMove(spec, [text], 2, 0)).toHaveProperty('error')
    expect(mirrorMove(spec, [text], 6, 0)).toMatchObject({ board: ['ON THE SEA'] })
    expect(mirrorSolved(spec, [text])).toBe(true)
  })
})
