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
// Expert editions have their own engraved vignettes, not recoloured chapter stamps.
function expertStamp(c: Pen, name: string) {
  switch (name) {
    case 'Lights':
      path(c, 'M18 122H53V72H88M145 72H177V122H212M34 141H199', undefined, tide, 4)
      path(c, 'M91 49H141L153 119H79Z', '#fbd88c', ink, 3)
      path(c, 'M84 50H147L137 34H94Z', ink, gold, 2)
      path(c, 'M106 34V24Q116 11 126 24V34M77 120H155V129H77Z', '#b58445', ink, 2)
      path(c, 'M105 56L101 112M127 56L132 112', undefined, gold, 3)
      path(c, 'M117 108Q98 93 117 76Q136 94 117 108Z', red)
      for (const [x, y] of [
        [28, 100],
        [55, 52],
        [174, 52],
        [202, 100],
      ])
        disk(c, x, y, 7, '#e6b65b', ink, 1.5)
      break
    case 'Radio':
      path(c, 'M35 100H175L203 126H57Z', '#2e565c', ink, 3)
      path(c, 'M57 126H203V139H57Z', '#9b7145', ink, 2)
      path(c, 'M100 100V78H120V100M84 75L163 48L169 60L90 86Z', '#d6aa62', ink, 3)
      disk(c, 89, 80, 12, red, ink, 2)
      disk(c, 163, 51, 12, '#f4d89c', ink, 2)
      path(c, 'M22 54H42V35H52V54H65V23H81V54H98V40H109V54H128', undefined, tide, 3)
      path(c, 'M147 27Q185 25 201 53M150 12Q200 11 220 46', undefined, gold, 2)
      break
    case 'Bunting':
      path(c, 'M27 18V148M203 18V148M17 147H39M192 147H214', undefined, ink, 4)
      path(c, 'M27 31L203 129M27 129L203 31', undefined, '#8f7352', 3)
      for (const [x, y, a, col] of [
        [61, 51, 0.5, red],
        [163, 106, 0.5, tide],
        [66, 107, -0.5, '#d2a352'],
        [166, 52, -0.5, '#456d81'],
      ] as const) {
        c.save()
        c.translate(x, y)
        c.rotate(a)
        path(c, 'M-19 0H19L0 33Z', col, '#8f7352', 1.5)
        c.restore()
      }
      disk(c, 115, 80, 14, '#f9e3b5', gold, 3)
      disk(c, 115, 80, 6, ink)
      break
    case 'Signs':
      disk(c, 115, 84, 64, '#e4c386', ink, 3)
      disk(c, 115, 84, 53, '#f9e4b6', gold, 2)
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8
        line(
          c,
          115 + Math.cos(a) * 44,
          84 + Math.sin(a) * 44,
          115 + Math.cos(a) * 51,
          84 + Math.sin(a) * 51,
          gold,
          2,
        )
      }
      path(c, 'M115 35L126 73L164 84L126 95L115 133L104 95L66 84L104 73Z', '#8eb0a1', ink, 1.5)
      path(c, 'M80 119L111 77L151 49L120 92Z', red, ink, 2)
      disk(c, 115, 84, 6, cream, ink, 2)
      text(c, 'N', 115, 28, 13, ink, sans, 750, 'center')
      break
    case 'Print':
      path(
        c,
        'M56 30H165V43H56ZM64 43H80V122H64ZM143 43H159V122H143ZM43 122H182V140H43Z',
        ink,
        gold,
        2,
      )
      path(c, 'M105 20H119V69H105ZM87 67H137V82H87Z', '#c49a55', ink, 2)
      path(c, 'M75 82H150V106H75Z', '#dcb77a', ink, 2)
      path(c, 'M88 105H167L194 136H115Z', '#fff0d1', gold, 2)
      text(c, 'Aa', 140, 120, 24, red, serif, 700, 'center')
      path(c, 'M112 29L187 17', undefined, ink, 5)
      disk(c, 188, 17, 8, red, ink, 2)
      break
    case 'Fleet':
      path(c, 'M19 28H211V139H19Z', '#89a69a', ink, 2)
      path(c, 'M19 47H211M19 121H211', undefined, '#b48c52', 7)
      for (const x of [66, 113, 160]) line(c, x, 47, x, 121, '#f5dcaa', 2)
      for (const [x, y, col] of [
        [25, 60, red],
        [72, 65, '#2e6b72'],
        [119, 57, '#bd8d45'],
      ] as const) {
        path(c, 'M' + x + ' ' + y + 'h35v36l-17.5 10l-17.5 -10Z', col, ink, 2)
        rect(c, x + 7, y + 8, 21, 17, cream, ink)
      }
      c.setLineDash([4, 4])
      c.strokeStyle = '#fff0d1'
      c.lineWidth = 2
      c.strokeRect(173, 60, 25, 46)
      c.setLineDash([])
      break
    case 'Narrows':
      path(
        c,
        'M21 26H91L103 49V116L85 142H21ZM209 26H139L127 49V116L145 142H209Z',
        '#c0a16d',
        ink,
        2,
      )
      path(c, 'M90 39L140 72M140 39L90 72M90 98L140 131M140 98L90 131', undefined, tide, 6)
      path(c, 'M105 82H125L120 93H110Z', red, ink, 2)
      for (const x of [40, 61, 169, 190]) line(c, x, 32, x, 136, '#e6c996', 2)
      break
    case 'Registry':
      path(c, 'M32 36L145 22L168 130L56 145Z', '#315963', ink, 3)
      path(c, 'M40 39L149 26L167 130L57 142Z', '#f8e2b4', gold, 2)
      for (let i = 0; i < 4; i++) {
        line(c, 64, 57 + i * 17, 140, 48 + i * 17, '#bfa36e', 2)
        text(c, String(i + 1).padStart(2, '0'), 67, 52 + i * 17, 12, ink, sans, 650)
      }
      path(c, 'M157 103Q180 42 212 23Q211 62 179 93L155 122Z', '#8da99a', ink, 2)
      line(c, 157, 119, 202, 37, ink, 2)
      disk(c, 174, 123, 20, red, gold, 2)
      path(c, 'M164 123L172 131L186 113', undefined, cream, 3)
      break
  }
}

function allLightsStamp(c: Pen) {
  const points = [
    [115, 18],
    [165, 35],
    [187, 83],
    [165, 131],
    [115, 148],
    [65, 131],
    [43, 83],
    [65, 35],
  ] as const
  disk(c, 115, 83, 72, undefined, gold, 1.5)
  disk(c, 115, 83, 49, '#264f57', ink, 2)
  path(c, 'M115 43L124 73L155 83L124 93L115 123L106 93L75 83L106 73Z', '#f1d18a', gold, 2)
  disk(c, 115, 83, 7, cream, gold, 2)
  points.forEach(([x, y], i) => {
    const [u, v] = points[(i + 1) % points.length]
    line(c, x, y, u, v, '#b78d50', 1.5)
    disk(c, x, y, 8, '#a77435', cream, 2)
    disk(c, x, y, 2.5, cream)
  })
  path(c, 'M24 157Q115 164 206 157', undefined, tide, 2)
}

function stamp(c: Pen, name: string, expert: boolean, all: boolean) {
  c.save()
  c.translate(82, 553)
  rect(c, 0, 0, 246, 183, '#f4dfb7', expert || all ? '#98713b' : '#c3a46d')
  c.strokeStyle = expert || all ? '#a77435' : '#c9b387'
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
  if (all) allLightsStamp(c)
  else if (expert) expertStamp(c, name)
  else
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
        path(
          c,
          'M49 121L70 119L60 143ZM101 115L123 115L112 140ZM159 118L181 121L169 143Z',
          '#719485',
        )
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
  if (expert || all) {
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
  const main = storyChapters.filter((p) => !p.requires)
  const sides = storyChapters.filter((p) => p.requires)
  const x = (i: number) => 152 + i * 155.2
  const y = all ? 839 : 865
  c.lineCap = 'round'
  line(c, x(0), y, x(main.length - 1), y, tide, 4)
  c.lineCap = 'butt'
  const expertMarks = (cx: number, cy: number) => {
    for (const dx of [-12, 0, 12]) {
      path(c, 'M' + (cx + dx) + ' ' + (cy - 4) + 'l4 4l-4 4l-4 -4Z', gold)
    }
  }
  if (all) {
    const branches = sides.map((p) => {
      const xs = Object.keys(p.requires ?? {})
        .map((name) => main.findIndex((m) => m.name === name))
        .filter((i) => i >= 0)
        .map(x)
      return { name: p.name, xs, cx: (Math.min(...xs) + Math.max(...xs)) / 2 }
    })
    c.save()
    c.setLineDash([5, 5])
    c.strokeStyle = '#a77435'
    c.lineWidth = 2
    for (const { xs, cx } of branches) {
      for (const sx of xs) {
        c.beginPath()
        c.moveTo(sx, y + 18)
        c.lineTo(sx, 890)
        c.quadraticCurveTo(sx, 900, sx + (cx - sx) * 0.15, 900)
        c.lineTo(cx, 900)
        c.stroke()
      }
      line(c, cx, 900, cx, 929, gold, 2)
    }
    c.restore()
    for (const { name, cx } of branches) {
      disk(c, cx, 929, 14, gold, cream, 2)
      text(c, name, cx, 956, 25, ink, serif, 650, 'center', 150)
      expertMarks(cx, 982)
    }
  }
  for (const [i, p] of main.entries()) {
    const cx = x(i)
    disk(c, cx, y, 19, '#366b69', '#f7e2b7', 2)
    text(c, String(i + 1), cx, y, 18, cream, sans, 750, 'center')
    text(c, p.name, cx, y - 32, 23, ink, serif, 650, 'center', 144)
    if (all) expertMarks(cx, y - 56)
  }
  if (all) {
    line(c, 197, 1014, 237, 1014, tide, 3)
    text(c, 'Main voyage', 247, 1014, 17, '#55716c', sans, 600)
    c.save()
    c.setLineDash([5, 5])
    line(c, 433, 1014, 473, 1014, gold, 2)
    c.restore()
    text(c, 'Side passage', 483, 1014, 17, '#55716c', sans, 600)
    expertMarks(718, 1014)
    text(c, 'Expert stops', 744, 1014, 17, '#55716c', sans, 600)
  } else {
    text(c, 'Six ports along the night crossing', 540, 936, 25, '#55716c', serif, 500, 'center')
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
  stamp(c, final ? '' : parent, expert, all)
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
