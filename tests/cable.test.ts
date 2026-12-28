import { describe, expect, it } from 'vitest'
import {
  bytes,
  cableInitial,
  cableMove,
  cableSolved,
  cableStages,
  seamOffsets,
  socketDepth,
  validateCable,
  type CableSpec,
} from '../src/crossing/cable.ts'

const spec: CableSpec = {
  lines: [
    { start: 'λX', goal: 'κY', limit: 3 },
    { start: 'κY', goal: 'λX', limit: 3 },
  ],
}

describe('Radio signals', () => {
  it.each(cableStages)('conserves the byte inventory in $name', ({ cable }) => {
    validateCable(cable!)
    expect(cableSolved(cable!, cableInitial(cable!))).toBe(false)
  })

  it('joins tails inside a character and keeps source wires unchanged', () => {
    const board = cableInitial(spec)
    const result = cableMove(spec, board, 1, 101)
    expect(result).toEqual({ board: ['κY', 'λX'], piece: 'κY' })
    expect(board).toEqual(['λX', 'κY'])
    expect(cableMove(spec, board, 101, 1)).toMatchObject({ board: ['κY', 'λX'] })
    expect(cableMove(spec, board, 2, 102)).toMatchObject({ board: ['λY', 'κX'] })
  })

  it('counts required continuation bytes across scalar widths', () => {
    const sequence = bytes('Aλ€🧭')
    expect([...sequence].map((_, i) => socketDepth(sequence, i))).toEqual([
      0, 0, 1, 0, 2, 1, 0, 3, 2, 1,
    ])
    expect(seamOffsets(spec, 3)).toEqual([1, 2])
    expect(seamOffsets({ ...spec, lastSeamOnly: true }, 3)).toEqual([2])
  })

  it('rejects invalid joints, locked cuts and excess wire lengths without rewriting a signal', () => {
    const board = cableInitial(spec)
    for (const [from, to] of [
      [1, 2],
      [1, 102],
      [0, 101],
      [3, 101],
      [1, 400],
      [1.5, 101],
    ]) {
      expect(cableMove(spec, board, from, to)).toHaveProperty('error')
    }
    expect(cableMove({ ...spec, lastSeamOnly: true }, board, 1, 101)).toHaveProperty('error')
    expect(cableMove(spec, ['ABC', 'CDE'], 1, 102)).toHaveProperty('error')
    expect(cableMove(spec, ['AB', 'CB'], 1, 101)).toHaveProperty('error')
    expect(cableMove(spec, ['\u0800', '€'], 1, 101)).toHaveProperty('error')
    expect(board).toEqual(cableInitial(spec))
  })

  it('preserves a leading BOM and rejects unpaired surrogates', () => {
    const wide = { lines: spec.lines.map((line) => ({ ...line, limit: 6 })) }
    expect(cableMove(wide, ['\ufeffA', 'AB'], 3, 101)).toMatchObject({ board: ['\ufeffB', 'AA'] })
    expect(() => bytes('A\ud800')).toThrow()
    expect(() => cableMove(spec, ['\udc00X', 'κY'], 1, 101)).toThrow()
  })

  it('matches exact bytes and distinguishes canonically equivalent spellings', () => {
    const raw = {
      lines: [
        { start: 'E\u0301', goal: 'É', limit: 3 },
        { start: 'É', goal: 'E\u0301', limit: 3 },
      ],
    }
    expect(cableSolved(raw, cableInitial(raw))).toBe(false)
    expect(cableSolved(raw, ['É', 'E\u0301'])).toBe(true)
    expect(() =>
      validateCable({ lines: [spec.lines[0], { ...spec.lines[1], goal: 'βX' }] }),
    ).toThrow()
  })
})
