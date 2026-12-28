import { describe, expect, it } from 'vitest'
import {
  mirrorInitial,
  mirrorMove,
  mirrorSolved,
  proof,
  wrap,
  type MirrorSpec,
} from '../src/crossing/mirror.ts'

describe('Signs', () => {
  it('mirrors the neutral arrow and preserves the source and end dot', () => {
    const source = 'X<אב•'
    expect(proof(source, [])).toBe('X<בא•')
    expect(proof(source, ['1.3.0'])).toBe('Xבא>•')
    expect(proof(source, ['1.3.2'])).toBe('Xבא>•')
    expect(proof(source, ['1.3.1'])).toBe('X<בא•')
    expect(proof(source, ['1.4.0'])).toBe('X•בא>')
  })

  it('rejects overlap and restores original order on removal', () => {
    const spec: MirrorSpec = { kind: 'direction', source: 'X<אב12•', goal: 'Xבא>12•', boxes: 2 }
    const state = mirrorInitial(spec)
    const first = mirrorMove(spec, state, 1, 9)
    if ('error' in first) throw new Error(first.error)
    expect(state).toEqual([])
    expect(mirrorSolved(spec, first.board)).toBe(true)
    expect(mirrorMove(spec, first.board, 3, 15)).toHaveProperty('error')
    expect(mirrorMove(spec, first.board, 1, -1)).toMatchObject({ board: [] })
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
