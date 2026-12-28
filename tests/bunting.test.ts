import { describe, expect, it } from 'vitest'
import {
  buntingInitial,
  buntingMove,
  buntingSolved,
  buntingStages,
  observe,
  validateBunting,
  type BuntingSpec,
} from '../src/crossing/bunting.ts'

const spec: BuntingSpec = {
  start: 'abcd',
  fixed: [2],
  views: [{ name: 'Deck', cut: 0, flags: ['b', 'a', 'c', null] }],
}

describe('The flag rope', () => {
  it.each(buntingStages)('validates $name', ({ bunting }) => {
    validateBunting(bunting!)
    expect(buntingSolved(bunting!, buntingInitial(bunting!))).toBe(false)
  })

  it('moves a single scalar to a gap in the original sequence without replacing the input', () => {
    const board = buntingInitial(spec)
    expect(buntingMove(spec, board, 0, 2)).toEqual({ board: ['b', 'a', 'c', 'd'], piece: 'a' })
    expect(buntingMove(spec, board, 1, 0)).toEqual({ board: ['b', 'a', 'c', 'd'], piece: 'b' })
    expect(buntingMove(spec, board, 2, 1)).toHaveProperty('error')
    expect(buntingMove(spec, board, 0, 4)).toHaveProperty('error')
    expect(buntingMove(spec, board, 0, 1)).toHaveProperty('error')
    expect(buntingMove(spec, board, -1, 4)).toHaveProperty('error')
    expect(board).toEqual(['a', 'b', 'c', 'd'])
  })

  it('regroups a cropped run of regional indicators independently', () => {
    const board = [...'🇩🇪🇫🇷🇵']
    const full = { name: 'Deck', cut: 0, flags: ['🇩🇪', '🇫🇷', '🇵'] }
    const crop = { name: 'Bow', cut: 1, flags: ['🇪🇫', '🇷🇵'] }
    expect(observe(board, full)).toMatchObject({ flags: full.flags, matched: true })
    expect(observe(board, crop)).toMatchObject({ flags: crop.flags, matched: true })
    expect(observe(board, { ...crop, flags: [null] }).matched).toBe(false)
    expect(observe(board, { ...crop, flags: [null, '🇷🇵'] }).matched).toBe(true)
  })

  it('separates zero-width spaces and joins pictographs with a zero-width joiner', () => {
    const flags = ['👩🏽‍🚀', '\u200b', '⛵']
    expect(observe([...flags.join('')], { name: 'Deck', cut: 0, flags })).toMatchObject({
      flags,
      matched: true,
    })
  })

  it('never forms a malformed substring when a UTF-16 cut lands inside a scalar', () => {
    const view = { name: 'Camera', cut: 3, unit: 'utf16' as const, flags: ['🚲'] }
    expect(observe([...'🎨🚲'], view)).toHaveProperty('error')
    expect(observe([...'🎨A🚲'], view)).toEqual({ flags: ['🚲'], start: 2, matched: true })
    expect(observe([...'A🎨🚲'], view)).toEqual({ flags: ['🚲'], start: 2, matched: true })
  })

  it('rejects malformed authored data and multiple clusters in a single target', () => {
    expect(() => validateBunting({ ...spec, start: 'a\ud800bc' })).toThrow()
    expect(() => validateBunting({ ...spec, fixed: [4] })).toThrow()
    expect(() =>
      validateBunting({ ...spec, views: [{ name: 'Deck', cut: 0, flags: ['ab'] }] }),
    ).toThrow()
    expect(() =>
      validateBunting({ ...spec, views: [{ name: 'Deck', cut: 4, flags: ['a'] }] }),
    ).toThrow()
  })
})
