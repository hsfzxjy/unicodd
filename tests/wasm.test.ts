import { readFile } from 'node:fs/promises'
import { beforeAll, expect, it } from 'vitest'
import init, {
  case_fold_text,
  normalize_text,
  skeleton_text,
} from '../src/lib/wasm/pkg/unicodd_core.js'
import { unpairedSurrogate } from '../src/lib/unicode.ts'

beforeAll(async () => {
  await init({
    module_or_path: await readFile(
      new URL('../src/lib/wasm/pkg/unicodd_core_bg.wasm', import.meta.url),
    ),
  })
})

it('preserves the pinned folding and skeleton vectors across the WASM boundary', async () => {
  const cases: { op: string; text: string; expected: string }[] = JSON.parse(
    await readFile(new URL('./fixtures/unicode-operations.json', import.meta.url), 'utf8'),
  )
  for (const { op, text, expected } of cases) {
    const operation = op === 'caseFold' ? case_fold_text : skeleton_text
    expect(JSON.parse(operation(new TextEncoder().encode(text)))).toEqual({
      ok: true,
      value: expected,
    })
  }
})

it('rejects invalid UTF-8 and unsupported forms; validates surrogate offsets before encoding', () => {
  const invalid = Uint8Array.of(0xff)
  for (const operation of [case_fold_text, skeleton_text]) {
    expect(JSON.parse(operation(invalid))).toMatchObject({
      ok: false,
      error: { code: 'invalid_input' },
    })
  }
  expect(JSON.parse(normalize_text(invalid, 'NFC'))).toMatchObject({ ok: false })
  expect(JSON.parse(normalize_text(Uint8Array.of(65), 'unknown'))).toMatchObject({ ok: false })
  expect(unpairedSurrogate('a\ud800')).toBe(1)
  expect(unpairedSurrogate('\ud83d\ude00')).toBeUndefined()
})
