import { minimums, type Postcard } from './postcards'
import { chapters, storyChapters, type Chapter } from './stages'

type Pen = CanvasRenderingContext2D
const ink = '#163a48'
const gold = '#a77435'
const tide = '#3f7477'
const cream = '#fff0d1'
const red = '#b15b47'
const serif = 'Georgia, serif'
const sans = 'system-ui, sans-serif'

type Passage = { subject: string; inscription: string; expert: string }
const passages: Record<string, Passage> = {
  Lights: {
    subject: 'Combining marks / Normalization',
    inscription: 'The last lamp is lit. The channel opens beneath the stars.',
    expert: 'Through narrow passages, even the smallest marks found a berth.',
  },
  Radio: {
    subject: 'UTF-8 / UTF-16 / UTF-32',
    inscription: 'Different signals, one message. Nell can hear the tower again.',
    expert: 'Every signal reached its receiver, despite the narrow channels.',
  },
  Bunting: {
    subject: 'Graphemes / Joiners / Flags',
    inscription: 'Separate threads now fly together along the ferry’s deck.',
    expert: 'Every pennant holds, even where the ropes cross.',
  },
  Signs: {
    subject: 'Bidirectional text / Line breaks',
    inscription: 'The harbour signs point the way, however they are read.',
    expert: 'Through unfamiliar directions and narrow windows, the signs are clear.',
  },
  Print: {
    subject: 'Case / Compatibility / Skeletons',
    inscription: 'The last ticket is stamped. The old press falls quiet.',
    expert: 'The brass letters are worn, but every final imprint is true.',
  },
  Fleet: {
    subject: 'Collation / Numeric ordering',
    inscription: 'The boats are in order. The quay is waiting for UNICODD.',
    expert: 'No berth was wasted, and every vessel is safely accounted for.',
  },
  Narrows: {
    subject: 'Encoding / Grapheme boundaries',
    inscription: 'Two channels meet. No flag is lost in the crossing.',
    expert: 'The tightest relay is complete, without losing a single signal.',
  },
  Registry: {
    subject: 'Text transformations / Collation',
    inscription: 'Every name has found its proper place in the register.',
    expert: 'The last entry is reconciled. The harbour ledger is complete.',
  },
}

function text(
  c: Pen,
  value: string,
  x: number,
  y: number,
  size: number,
  color = ink,
  font = serif,
  weight = 500,
  align: CanvasTextAlign = 'left',
  width = 940,
) {
  c.font = weight + ' ' + size + 'px ' + font
  c.textAlign = align
  c.textBaseline = 'middle'
  c.fillStyle = color
  c.fillText(value, x, y, width)
}
function path(c: Pen, d: string, fill?: string, stroke?: string, width = 2) {
  const p = new Path2D(d)
  if (fill) {
    c.fillStyle = fill
    c.fill(p)
  }
  if (stroke) {
    c.strokeStyle = stroke
    c.lineWidth = width
    c.stroke(p)
  }
}
function line(c: Pen, x: number, y: number, u: number, v: number, color = tide, width = 2) {
  c.strokeStyle = color
  c.lineWidth = width
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(u, v)
  c.stroke()
}
function disk(c: Pen, x: number, y: number, r: number, fill?: string, stroke?: string, width = 2) {
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  if (fill) {
    c.fillStyle = fill
    c.fill()
  }
  if (stroke) {
    c.strokeStyle = stroke
    c.lineWidth = width
    c.stroke()
  }
}
function rect(c: Pen, x: number, y: number, w: number, h: number, fill: string, stroke?: string) {
  c.fillStyle = fill
  c.fillRect(x, y, w, h)
  if (stroke) {
    c.strokeStyle = stroke
    c.lineWidth = 2
    c.strokeRect(x, y, w, h)
  }
}
function words(
  c: Pen,
  value: string,
  x: number,
  y: number,
  width: number,
  size: number,
  color = ink,
  align: CanvasTextAlign = 'left',
  lineHeight = size * 1.2,
) {
  c.font = '500 ' + size + 'px ' + serif
  const rows: string[] = []
  let row = ''
  for (const word of value.split(/\s+/)) {
    const next = row ? row + ' ' + word : word
    if (row && c.measureText(next).width > width) {
      rows.push(row)
      row = word
    } else row = next
  }
  rows.push(row)
  rows.forEach((r, i) => text(c, r, x, y + lineHeight * i, size, color, serif, 500, align, width))
}
function stamp(c: Pen, name: string, expert: boolean) {
  c.save()
  c.translate(82, 553)
  rect(c, 0, 0, 246, 183, '#f4dfb7', expert ? '#98713b' : '#c3a46d')
  c.strokeStyle = expert ? '#a77435' : '#c9b387'
  c.lineWidth = 1
  c.strokeRect(7, 7, 232, 169)
  for (const [x, y] of [
    [13, 13],
    [233, 13],
    [13, 170],
    [233, 170],
  ])
    disk(c, x, y, 2.8, gold)
  c.translate(8, 7)
  // Each stamp is a compact ink-and-colour illustration, not a generic badge.
  switch (name) {
    case 'Lights':
      for (const [x, y, r, glyph] of [
        [61, 98, 29, 'A'],
        [123, 48, 28, 'É'],
        [184, 98, 29, 'Ô'],
      ] as const) {
        disk(c, x, y, r, '#264f57', '#a77435', 3)
        disk(c, x, y, r - 6, '#ffdb8f', '#e1af57', 1)
        text(c, glyph, x, y, 31, '#263d40', serif, 700, 'center')
      }
      path(c, 'M83 78L101 63M144 64L161 80M90 98H154', undefined, tide, 3)
      path(c, 'M29 141Q63 131 97 141T165 141T205 141', undefined, '#69958e', 2)
      break
    case 'Radio':
      path(c, 'M32 126H198V63Q198 54 189 54H41Q32 54 32 63Z', '#274b54', '#98693d', 3)
      path(c, 'M60 54L138 15', undefined, ink, 4)
      path(c, 'M127 28Q143 41 145 54M149 19Q174 35 179 54', undefined, gold, 2)
      rect(c, 44, 67, 119, 39, '#eacb8e', '#102e38')
      path(c, 'M51 87H59L66 75L75 100L86 77L98 91L111 73L120 96L130 87H155', undefined, tide, 3)
      disk(c, 180, 87, 10, '#cba56a', '#122f40', 2)
      rect(c, 45, 113, 79, 5, '#8ca7a0')
      text(c, 'UTF', 175, 119, 12, '#f2d39a', sans, 700, 'center')
      break
    case 'Bunting':
      path(c, 'M24 40Q114 99 205 38', undefined, '#9b7548', 3)
      for (const [x, y, col] of [
        [38, 48, red],
        [79, 65, tide],
        [121, 72, '#daa94f'],
        [161, 65, '#456d81'],
        [200, 46, red],
      ] as const) {
        c.save()
        c.translate(x, y)
        path(c, 'M-19 -3H19L0 39Z', col, '#936b48', 1.5)
        c.restore()
      }
      path(c, 'M20 125Q116 107 210 125', undefined, '#8f7352', 2)
      path(c, 'M49 121L70 119L60 143ZM101 115L123 115L112 140ZM159 118L181 121L169 143Z', '#719485')
      break
    case 'Signs':
      path(c, 'M48 75H183L207 53L183 31H48L24 53Z', '#2c6970', '#84663c', 2)
      text(c, 'ABC', 110, 53, 25, '#fff2ce', serif, 650, 'center')
      path(c, 'M48 126H183L207 104L183 82H48L24 104Z', '#b66b50', '#84663c', 2)
      c.save()
      c.translate(115, 104)
      c.scale(-1, 1)
      text(c, 'ABC', 0, 0, 25, '#fff0d1', serif, 650, 'center')
      c.restore()
      path(c, 'M33 28L33 129M198 31L198 129', undefined, '#7a6d52', 3)
      break
    case 'Print':
      rect(c, 32, 34, 168, 101, '#294c55', '#a77f49')
      rect(c, 41, 42, 151, 78, '#dcbf86')
      for (const [x, y, t] of [
        [64, 75, 'ß'],
        [116, 75, 'A'],
        [166, 75, 'İ'],
      ] as const) {
        rect(c, x - 22, y - 23, 44, 48, '#f9e3b5', '#9c7040')
        text(c, t, x, y, 30, ink, serif, 700, 'center')
      }
      rect(c, 45, 120, 143, 10, '#a66048')
      path(c, 'M100 34V23H132V34', undefined, gold, 3)
      break
    case 'Fleet':
      for (const [x, y, label, col] of [
        [40, 50, '02', '#ba644b'],
        [89, 88, '10', '#2e6b72'],
        [138, 126, '11', '#bd8d45'],
      ] as const) {
        c.save()
        c.translate(x, y)
        path(c, 'M0 0H62L54 17H12Z', col, '#a07a48', 1.5)
        rect(c, 18, -12, 29, 12, '#fae4b5', '#9e7b4b')
        text(c, label, 33, 7, 14, '#fff0d1', sans, 700, 'center')
        c.restore()
      }
      path(c, 'M26 145H205M26 145V19H205', undefined, tide, 3)
      break
    case 'Narrows':
      path(
        c,
        'M24 58H80Q101 58 101 82T122 106H202M24 107H73Q94 107 94 82T122 58H202',
        undefined,
        tide,
        5,
      )
      for (const [x, y] of [
        [25, 58],
        [25, 107],
        [205, 58],
        [205, 107],
      ])
        disk(c, x, y, 12, '#e7bd70', ink, 2)
      path(c, 'M92 48H141V78L117 94L92 78Z', red, '#957040', 2)
      path(c, 'M107 54L126 74M126 54L107 74', undefined, '#fff1d0', 3)
      break
    case 'Registry':
      path(
        c,
        'M32 29Q70 22 116 40Q162 22 200 29V137Q163 129 116 145Q69 129 32 137Z',
        '#fff0d1',
        '#9d784a',
        3,
      )
      path(c, 'M116 40V145', undefined, '#b99c69', 2)
      for (let i = 0; i < 3; i++) {
        line(c, 48, 58 + i * 26, 102, 65 + i * 26, '#c4a371')
        line(c, 130, 65 + i * 26, 186, 58 + i * 26, '#c4a371')
        text(c, ['I', 'ı', 'i'][i], 58, 51 + i * 26, 17, ink, serif, 700)
        text(c, ['01', '02', '03'][i], 143, 51 + i * 26, 17, tide, sans, 600)
      }
      disk(c, 180, 126, 19, red, gold, 2)
      path(c, 'M170 126L178 134L191 118', undefined, '#feebbd', 3)
      break
    default:
      // The ferry marks the completed night; the eight-point compass marks every port.
      disk(c, 115, 83, 60, undefined, gold, 2)
      disk(c, 115, 83, 46, undefined, '#d4aa63', 1)
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4
        line(
          c,
          115 + Math.cos(a) * 49,
          83 + Math.sin(a) * 49,
          115 + Math.cos(a) * 61,
          83 + Math.sin(a) * 61,
          gold,
          2,
        )
      }
      path(c, 'M37 95H197L180 116H53Z', ink)
      path(c, 'M44 93H190L183 101H45Z', red)
      rect(c, 69, 64, 96, 29, '#e9bd81', ink)
      rect(c, 88, 49, 58, 15, '#e9bd81', ink)
      for (let x = 76; x <= 150; x += 13) rect(c, x, 72, 7, 8, ink)
      text(c, 'UNICODD', 116, 106, 13, '#fce5ba', sans, 750, 'center')
  }
  if (expert) {
    // A second gilt edge makes the expert edition distinct without inventing new lore.
    c.strokeStyle = '#a77435'
    c.lineWidth = 1.5
    c.strokeRect(4, 4, 222, 159)
  }
  c.restore()
}

function station(
  c: Pen,
  x: number,
  y: number,
  n: string,
  label: string,
  expert = false,
  maxWidth = 188,
) {
  disk(c, x, y, 17, expert ? '#a77435' : '#366b69', '#f7e2b7', 2)
  text(c, n, x, y, 17, cream, sans, 750, 'center')
  words(c, label, x, y + 35, maxWidth, 21, ink, 'center', 24)
}

function route(c: Pen, chapter: Chapter) {
  const n = chapter.stops.length
  const first = n > 4 ? Math.ceil(n / 2) : n
  const second = n - first
  const points: { x: number; y: number; name: string }[] = []
  chapter.stops.forEach((s, i) => {
    const row = i < first ? 0 : 1
    const column = row === 0 ? i : i - first
    const count = row === 0 ? first : second
    const x = count === 1 ? (row === 1 ? 910 : 540) : 170 + (740 * column) / (count - 1)
    points.push({
      x: row === 0 ? x : 1080 - x,
      y: row === 0 ? (second ? 804 : 854) : 940,
      name: s.name,
    })
  })
  c.strokeStyle = tide
  c.lineWidth = 3
  c.lineCap = 'round'
  c.beginPath()
  points.forEach((p, i) => {
    if (i === 0) c.moveTo(p.x, p.y)
    else if (i === first) {
      const previousY = points[i - 1].y
      c.lineTo(979, previousY)
      c.quadraticCurveTo(1006, previousY, 1006, previousY + 27)
      c.lineTo(1006, p.y - 27)
      c.quadraticCurveTo(1006, p.y, 979, p.y)
      c.lineTo(p.x, p.y)
    } else c.lineTo(p.x, p.y)
  })
  c.stroke()
  c.lineCap = 'butt'
  const maxNameWidth = first === 4 ? 197 : Math.min(244, 740 / Math.max(1, first - 1) - 24)
  points.forEach((p, i) => {
    station(c, p.x, p.y, String(i + 1), p.name, !!chapter.expertOf, maxNameWidth)
    if (chapter.expertOf && minimums[p.name])
      text(
        c,
        minimums[p.name] + ' moves optimal',
        p.x,
        p.y + 91,
        20,
        gold,
        sans,
        650,
        'center',
        maxNameWidth,
      )
  })
}
function fullRoute(c: Pen, all: boolean) {
  const points: Record<string, [number, number]> = {
    Lights: [175, 824],
    Radio: [540, 824],
    Bunting: [905, 824],
    Signs: [905, 965],
    Print: [540, 965],
    Fleet: [175, 965],
    Narrows: [540, 884],
    Registry: [175, 884],
  }
  const main = storyChapters.filter((p) => !p.requires)
  c.strokeStyle = tide
  c.lineWidth = 3
  c.beginPath()
  main.forEach((p, i) => {
    const [x, y] = points[p.name]
    if (!i) c.moveTo(x, y)
    else c.lineTo(x, y)
  })
  c.stroke()
  if (all) {
    c.save()
    c.setLineDash([5, 6])
    c.strokeStyle = '#a774358c'
    c.lineWidth = 2
    for (const p of storyChapters.filter((p) => p.requires)) {
      const [x, y] = points[p.name]
      for (const from of Object.keys(p.requires ?? {})) {
        const [u, v] = points[from]
        c.beginPath()
        c.moveTo(u, v)
        c.lineTo(x, y)
        c.stroke()
      }
    }
    c.restore()
  }
  for (const [i, p] of main.entries()) {
    const [x, y] = points[p.name]
    disk(c, x, y, 17, '#366b69', '#f7e2b7', 2)
    text(c, String(i + 1), x, y, 17, cream, sans, 750, 'center')
    text(c, p.name, x, y + (i < 3 ? -34 : 35), 21, ink, serif, 600, 'center', 180)
  }
  if (all) {
    for (const p of storyChapters.filter((p) => p.requires)) {
      const [x, y] = points[p.name]
      disk(c, x, y, 13, '#a77435', cream, 2)
      text(
        c,
        p.name,
        x,
        y + (p.name === 'Narrows' ? 30 : -27),
        21,
        '#79532c',
        serif,
        600,
        'center',
        150,
      )
    }
  }
}

export function printVoyage(c: Pen, card: Postcard, chapter?: Chapter) {
  const final = card.id === 'crossing' || card.id === 'all-stops'
  const all = card.id === 'all-stops'
  const parent = chapter?.expertOf ?? chapter?.name ?? ''
  const entry = passages[parent]
  const expert = !!chapter?.expertOf
  const count = final
    ? all
      ? chapters.reduce((a, p) => a + p.stops.length, 0)
      : storyChapters.filter((p) => !p.requires).reduce((a, p) => a + p.stops.length, 0)
    : (chapter?.stops.length ?? 0)
  stamp(c, final ? '' : parent, expert || all)
  const x = 362
  text(
    c,
    final
      ? all
        ? 'THE COMPLETE CHART'
        : 'THE LAST CROSSING'
      : expert
        ? 'EXPERT PASSAGE'
        : 'PASSAGE COMPLETE',
    x,
    573,
    24,
    gold,
    sans,
    750,
  )
  text(c, String(count) + ' stops charted', x, 624, 48, ink, serif, 600, 'left', 642)
  const note = final
    ? all
      ? 'Six main ports, two side passages, and every expert challenge.'
      : 'Six ports. One last crossing. Nell is safely home.'
    : expert
      ? entry?.expert
      : entry?.inscription
  words(c, note ?? 'The passage is complete.', x, 676, 636, 28, ink, 'left', 34)
  const subject = final
    ? all
      ? '47 story stops / 24 expert stops'
      : 'Main voyage / Daybreak'
    : entry?.subject
  text(c, subject ?? '', x, 744, 22, '#55716c', sans, 600, 'left', 642)
  line(c, 70, 768, 1010, 768, '#c7ab79', 2)
  if (final) fullRoute(c, all)
  else if (chapter) route(c, chapter)
}
