import { readFile } from 'node:fs/promises'
import { beforeAll, describe, expect, it } from 'vitest'
import initWasm from '../src/lib/wasm/pkg/unicodd_core.js'
import { chapters, stages } from '../src/crossing/stages'
import { hasLogbookCard, logbookCards } from '../src/crossing/logbookCards'
import { packet } from '../src/crossing/cable'
import { observe } from '../src/crossing/bunting'
import { proof } from '../src/crossing/mirror'
import { stamp } from '../src/crossing/print'

beforeAll(async () => {
  const wasm = await readFile(new URL('../src/lib/wasm/pkg/unicodd_core_bg.wasm', import.meta.url))
  await initWasm({ module_or_path: wasm })
})

describe('logbook cards match the authored stops', () => {
  it('has 27 illustrated, annotated cards at the chosen discovery stops', () => {
    expect(new Set(stages.map((stage) => stage.name)).size).toBe(stages.length)
    expect(Object.keys(logbookCards)).toHaveLength(27)
    expect(
      Object.keys(logbookCards).every((name) => stages.some((stage) => stage.name === name)),
    ).toBe(true)
    expect(
      chapters
        .filter((chapter) => !chapter.expertOf)
        .map((chapter) => chapter.stops.filter((stop) => hasLogbookCard(stop.name)).length),
    ).toEqual([3, 4, 5, 3, 6, 4, 1, 1])
    for (const chapter of chapters) {
      for (const stop of chapter.stops) {
        if (!hasLogbookCard(stop.name)) continue
        const card = logbookCards[stop.name]
        expect(card.chapter).toBe(chapter.name)
        expect(card.plate).toHaveLength(3)
        expect(card.plate.every((text) => text.trim().length > 0)).toBe(true)
        expect(card.note.trim().length).toBeGreaterThan(0)
        expect(stop.fact?.trim().length).toBeGreaterThan(0)
      }
    }
  })

  it('checks the canonical compositions used in Lights', () => {
    expect('E\u0301'.normalize('NFC')).toBe('É')
    expect('A\u0300'.normalize('NFC')).toBe('À')
    expect('A\u0302\u0323'.normalize('NFC')).toBe('Ậ')
    expect('A\u0323\u0302'.normalize('NFC')).toBe('Ậ')
    expect('Ậ'.normalize('NFD')).toBe('A\u0323\u0302')
    expect('O\u0323'.normalize('NFC')).toBe('Ọ')
    expect('E\u0302'.normalize('NFC')).toBe('Ê')
    expect('A\u0323'.normalize('NFC')).toBe('Ạ')
  })

  it('checks the actual receiver units and normalized spellings in Radio and Narrows', () => {
    const gate8 = { encoding: 'UTF-8' as const, width: 4 }
    const gate16 = { encoding: 'UTF-16' as const, width: 2 }
    const gate32 = { encoding: 'UTF-32' as const, width: 2 }
    expect(packet('A🐟', gate16).prefix).toBe('A')
    expect(packet('⚓🐟', gate32).tiles.map((tile) => tile.units)).toEqual([1, 1])
    expect(packet('⚓🐟', gate16).tiles.map((tile) => tile.units)).toEqual([1, 2])
    expect(packet('灯A', gate8).tiles.map((tile) => tile.units)).toEqual([3, 1])
    expect([...new TextEncoder().encode('灯')]).toEqual([0xe7, 0x81, 0xaf])
    expect(packet('Å', gate8).tiles[0].units).toBe(2)
    expect('Å'.normalize('NFD')).toBe('A\u030a')
    expect(packet('Å'.normalize('NFD'), gate8).tiles.map((tile) => tile.units)).toEqual([1, 2])
    expect(packet('É', gate16).tiles[0].units).toBe(1)
    expect(packet('E\u0301', gate16).tiles.map((tile) => tile.units)).toEqual([1, 1])
    expect(packet('🇺🇸', { encoding: 'Grapheme', width: 1 }).prefix).toBe('🇺🇸')
    expect(packet('E\u0301', { encoding: 'Grapheme', width: 1 }).prefix.normalize('NFC')).toBe('É')
  })

  it('checks the flag, joiner and camera illustrations against grapheme segmentation', () => {
    const view = (cut: number) => ({ name: 'Example', cut, flags: [] })
    expect(observe([...'🧑‍🔧'], view(0)).flags).toEqual(['🧑‍🔧'])
    expect(observe([...'👩🏽‍🍳'], view(0)).flags).toEqual(['👩🏽‍🍳'])
    expect(observe([...'🇨🇦🇺🇸🇲'], view(0)).flags).toEqual(['🇨🇦', '🇺🇸', '🇲'])
    expect(observe([...'🇨🇦🇺🇸🇲'], view(1)).flags).toEqual(['🇦🇺', '🇸🇲'])
    expect(observe([...'👩‍🍳\u200b👨‍🔧'], view(0)).flags).toEqual(['👩‍🍳', '\u200b', '👨‍🔧'])
    const camera = { name: 'Camera', cut: 3, unit: 'utf16' as const, flags: [] }
    expect(observe([...'🧑‍🔧'], camera).flags).toEqual(['🔧'])
    expect(observe([...'🇨🇦'], camera)).toHaveProperty('error')
  })

  it('checks the visual ordering in the Signs examples without altering source code points', () => {
    expect(proof('<דנה', [])).toBe('הנד>')
    expect(proof('<דנה12', ['4'])).toBe('הנד>12')
    expect(proof('דנה12', [])).toBe('12הנד')
    expect(proof('>לב', [])).toBe('בל<')
  })

  it('checks the actual Print stamps against the illustrated transformations', () => {
    expect(stamp('press', 'NºⅣ')).toBe('NoIV')
    expect(stamp('upper', 'ß')).toBe('SS')
    expect(stamp('lower', 'ΟΣ')).toBe('ος')
    expect(stamp('lower', 'Σ')).toBe('σ')
    expect(stamp('turkish', 'Iİ')).toBe('ıi')
    expect(stamp('lower', 'İ')).toBe('i\u0307')
    expect(stamp('skeleton', 'КА')).toBe('KA')
    expect(stamp('skeleton', 'm\u200b')).toBe('rn')
    expect(stamp('lower', 'ς')).toBe('ς')
    expect(stamp('caseFold', 'ς')).toBe('σ')
    expect(stamp('press', '⑩')).toBe('10')
  })

  it('checks the collation comparisons with the same options as the actual piers', () => {
    const sort = (locale: string, numeric = false) =>
      new Intl.Collator(locale, { usage: 'sort', sensitivity: 'base', numeric }).compare
    expect(sort('en')('A', 'Å')).toBe(0)
    expect(sort('en')('Å', 'Ä')).toBe(0)
    expect(sort('sv')('Z', 'Å')).toBeLessThan(0)
    expect(sort('sv')('Å', 'Ä')).toBeLessThan(0)
    expect(sort('sv')('Ä', 'Ö')).toBeLessThan(0)
    expect(sort('de')('A', 'Ä')).toBe(0)
    expect(sort('de')('O', 'Ö')).toBe(0)
    expect(sort('tr')('I', 'ı')).toBe(0)
    expect(sort('tr')('İ', 'i')).toBe(0)
    expect(sort('tr')('ı', 'i')).toBeLessThan(0)
    expect(sort('en')('10', '2')).toBeLessThan(0)
    expect(sort('en', true)('2', '10')).toBeLessThan(0)
    expect(sort('en', true)('2', '02')).toBe(0)
    expect(sort('en', true)('Å2', 'A02')).toBe(0)
    expect(sort('en', true)('A02', 'Ä10')).toBeLessThan(0)
    expect(sort('en', true)('10', '010')).toBe(0)
    expect(sort('sv', true)('A02', 'Å2')).toBeLessThan(0)
    expect(sort('en', true)('⑩', '10')).not.toBe(0)
  })
})
