import { readFile, writeFile } from 'node:fs/promises'
import { crc32, deflateSync } from 'node:zlib'
import { beamRadiance } from '../src/crossing/light.ts'

// Bake the same exact RGBA pixels as the former runtime canvas. An ordinary
// image can be decoded again by the browser after its backing surface is lost.
const size = 320
const pixels = Buffer.alloc(size * (1 + size * 4))
for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    const offset = y * (size * 4 + 1) + 1 + x * 4
    pixels[offset] = 255
    pixels[offset + 1] = 227
    pixels[offset + 2] = 164
    pixels[offset + 3] = Math.round(beamRadiance(y / (size - 1), (x / (size - 1)) * 2 - 1) * 255)
  }
}
function chunk(type, contents) {
  const bytes = Buffer.concat([Buffer.from(type), contents])
  const length = Buffer.alloc(4)
  length.writeUInt32BE(contents.length)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(bytes))
  return Buffer.concat([length, bytes, crc])
}
const header = Buffer.alloc(13)
header.writeUInt32BE(size)
header.writeUInt32BE(size, 4)
header[8] = 8
header[9] = 6
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', header),
  chunk('IDAT', deflateSync(pixels, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
])
const file = new URL('../src/crossing/beam.png', import.meta.url)
if (process.argv.includes('--check')) {
  const stored = await readFile(file)
  if (!stored.equals(png))
    throw new Error('Beam texture is stale; run node scripts/generate-beam.mjs')
} else await writeFile(file, png)
