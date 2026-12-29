import QRCode from 'qrcode'
import { printSpecial } from './specialArt'
import { printCoast, printLogbookPlate } from './postcardCoast'
import { cardTitle, chapterForCard, minimums, type Postcard, stageForCard } from './postcards'
import { storyProgress, stages, storyChapters } from './stages'
import type { Stage } from './rules'
import { logbookCards } from './logbookCards'
import { flagImage, isFlag, regionalCode } from './flagArt'
import { observe } from './bunting'
import { pierName } from './fleet'
import { mirrorInitial, proof, wrap } from './mirror'
import { routeGeometry } from './routeGeometry'

const W = 1080
const H = 1350
const ink = '#163a48'
const paper = '#fff0d1'
const gold = '#a77435'
const serif = 'Georgia, "Segoe UI Emoji", "Noto Color Emoji", serif'
const sans = 'system-ui, sans-serif'
type Ctx = CanvasRenderingContext2D
const segment = new Intl.Segmenter('en', { granularity: 'grapheme' })
function glyphs(s: string) {
  return Array.from(segment.segment(s), (x) => x.segment)
}

function text(
  c: Ctx,
  value: string,
  x: number,
  y: number,
  size: number,
  color = ink,
  font = serif,
  weight = 500,
  align: CanvasTextAlign = 'left',
  maxWidth?: number,
) {
  c.font = weight + ' ' + size + 'px ' + font
  c.fillStyle = color
  c.textAlign = align
  c.textBaseline = 'middle'
  if (maxWidth === undefined) c.fillText(value, x, y)
  else c.fillText(value, x, y, maxWidth)
}
function line(c: Ctx, x1: number, y1: number, x2: number, y2: number, color: string, width = 1) {
  c.strokeStyle = color
  c.lineWidth = width
  c.beginPath()
  c.moveTo(x1, y1)
  c.lineTo(x2, y2)
  c.stroke()
}
function poly(c: Ctx, points: number[][], color: string) {
  c.fillStyle = color
  c.beginPath()
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  c.closePath()
  c.fill()
}
function circle(c: Ctx, x: number, y: number, radius: number, color: string) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, radius, 0, Math.PI * 2)
  c.fill()
}
function para(
  c: Ctx,
  value: string,
  x: number,
  top: number,
  width: number,
  size: number,
  color = ink,
  font = serif,
  weight = 500,
) {
  c.font = weight + ' ' + size + 'px ' + font
  const rows: string[] = []
  for (const paragraph of value.split('\n')) {
    let row = ''
    for (const word of paragraph.split(/\s+/)) {
      const next = row ? row + ' ' + word : word
      if (row && c.measureText(next).width > width) {
        rows.push(row)
        row = word
      } else row = next
    }
    rows.push(row)
  }
  rows.forEach((row, i) =>
    text(c, row, x, top + size * 0.55 + i * size * 1.32, size, color, font, weight, 'left', width),
  )
  return rows.length * size * 1.32
}
function scene(c: Ctx, progress: number, complete: boolean) {
  const dawn = complete || progress > 0.72
  const sky = c.createLinearGradient(0, 0, 0, 355)
  sky.addColorStop(0, dawn ? '#1a3a54' : '#111c38')
  sky.addColorStop(0.78, dawn ? '#e6ae83' : '#38425e')
  sky.addColorStop(1, dawn ? '#f0ca92' : '#6e737f')
  c.fillStyle = sky
  c.fillRect(0, 0, W, 352)
  if (!dawn) {
    let seed = 72
    for (let i = 0; i < 68; i++) {
      seed = (seed * 16807) % 2147483647
      const x = seed % 1080
      seed = (seed * 16807) % 2147483647
      circle(c, x, seed % 210, i % 9 === 0 ? 2.4 : 1.2, '#e7e3ce')
    }
  }
  circle(c, dawn ? 448 : 280, dawn ? 155 : 83, dawn ? 47 : 38, dawn ? '#ffe6ad' : '#e2e9eb')
  poly(
    c,
    [
      [0, 174],
      [110, 118],
      [250, 213],
      [382, 180],
      [520, 250],
      [675, 193],
      [822, 121],
      [950, 178],
      [1080, 98],
      [1080, 352],
      [0, 352],
    ],
    dawn ? '#64727c' : '#343c59',
  )
  poly(
    c,
    [
      [0, 137],
      [74, 190],
      [145, 177],
      [254, 264],
      [345, 242],
      [428, 286],
      [0, 325],
    ],
    '#183b4c',
  )
  poly(
    c,
    [
      [1080, 145],
      [1010, 197],
      [942, 178],
      [880, 254],
      [775, 285],
      [1080, 330],
    ],
    '#163748',
  )
  const sea = c.createLinearGradient(0, 272, 0, 355)
  sea.addColorStop(0, '#3c7780')
  sea.addColorStop(1, '#143e50')
  c.fillStyle = sea
  c.fillRect(0, 272, W, 82)
  for (let i = 0; i < 30; i++) {
    const x = (i * 149 + 31) % W,
      y = 278 + ((i * 17) % 70),
      length = 15 + ((i * 19) % 72)
    line(c, x, y, x + length, y, i % 5 === 0 ? '#c49e6e66' : '#7aabb336', 2)
  }
  // Reuse the authored ferry and lighthouse silhouettes, not a raster screenshot.
  const fillPath = (d: string, fill: string) => {
    c.fillStyle = fill
    c.fill(new Path2D(d))
  }
  const tx = 905
  if (!dawn) {
    const glow = c.createRadialGradient(tx, 116, 4, tx, 116, 62)
    glow.addColorStop(0, '#ffdfa299')
    glow.addColorStop(1, '#ffdfa200')
    circle(c, tx, 116, 62, '#ffdfa20b')
    c.fillStyle = glow
    c.fillRect(tx - 62, 54, 124, 124)
    const beam = c.createLinearGradient(tx, 116, tx - 265, 278)
    beam.addColorStop(0, '#ffe2a655')
    beam.addColorStop(1, '#ffe2a600')
    c.fillStyle = beam
    c.beginPath()
    c.moveTo(tx, 116)
    c.lineTo(tx - 215, 275)
    c.lineTo(tx - 330, 275)
    c.closePath()
    c.fill()
  }
  c.save()
  c.translate(tx - 102, 71)
  c.scale(1.2, 1.48)
  fillPath(
    'M0 156L19 142 29 144 41 130 53 131 64 119 100 118 116 130 131 129 153 149 170 157 147 162 118 160 110 166 84 163 66 168 31 163z',
    '#122841',
  )
  fillPath(
    'M10 154L21 142 29 144 33 139 30 147 23 151zM32 147L42 131 53 131 61 125 57 134 45 140zM58 148L72 128 81 126 77 134 69 141zM106 131L116 130 131 129 135 136 124 135z',
    '#344d5f',
  )
  fillPath('M49 130V117L57 111 71 116V130zM99 130V115L120 115V130z', '#cda592')
  fillPath('M45 118L55 108H74V117zM97 116L106 106 122 114V117z', '#a84744')
  fillPath('M54 120h5v6h-5zM111 119h5v6h-5z', '#ffe59e')
  fillPath('M69 51H101L110 128H60z', '#ffefc2')
  fillPath('M69 52H101L103 69H67zM65 87H105L107 105H63zM61 122H109L110 129H60z', '#e45d49')
  fillPath('M91 52H101L110 129H96z', '#aa8d7d66')
  fillPath('M82 60h5v9h-5zM79 88h5v9h-5zM79 116q0-7 6-7t6 7v12H79zM63 47H107L104 54H66z', '#242b40')
  fillPath('M69 29H101V46H69z', '#ffce78')
  fillPath('M69 29h3v18h-3zM82 29h3v18h-3zM98 29h3v18h-3zM63 29L82 17V11H88V17L107 29z', '#374253')
  fillPath('M65 27L82 17H88L99 27z', '#f47154')
  c.restore()
  const bx = 260 + Math.min(1, progress) * 420,
    by = 287
  c.save()
  c.translate(bx - 155, by - 109)
  c.scale(1.3, 1.3)
  fillPath('M6 80H182L199 77 236 73 221 97Q183 103 88 100L19 99z', '#172d40')
  fillPath('M16 79H175L194 75 234 73 231 79 195 82 18 83z', '#ffdb9c')
  fillPath('M19 94H224L221 97Q183 103 88 100L24 100z', '#b94337')
  fillPath('M19 94H224L222 97H21z', '#f26647')
  text(c, 'UNICODD', 120, 89, 11, '#fff0cd', sans, 800, 'center')
  fillPath('M41 57H183L196 79H41zM73 40H152L160 56H73zM141 31H175L187 52H141z', '#fbe8bf')
  fillPath('M33 53H189V58H33zM135 29H178L181 33H135zM49 35H70L68 53H53z', '#fc6748')
  fillPath(
    'M48 32H71V37H48zM45 61H180L186 74H45zM78 40H134V51H78zM145 35H174L180 47H145z',
    '#1b3044',
  )
  for (let i = 1; i <= 11; i++) fillPath('M' + (35 + i * 12) + ' 63h8v9h-8z', '#ffcc72')
  fillPath(
    'M80 42h10v7H80zM93 42h10v7H93zM106 42h10v7H106zM119 42h12v7H119zM147 37h10v8h-10zM160 37h11l4 8h-15z',
    '#ffcc72',
  )
  fillPath('M108 5L132 9 108 15z', '#e04b3d')
  c.strokeStyle = '#f8dca0'
  c.lineWidth = 1.6
  c.stroke(
    new Path2D(
      'M107 4V38M97 19H113M34 61H15L20 77M195 72H224L229 62H195M209 63V73M22 64V78M30 64V78M197 63V73M118 27L170 14 178 29M170 14V30',
    ),
  )
  circle(c, 206, 86, 2, '#ffce78')
  circle(c, 212, 86, 2, '#ffce78')
  c.restore()
  for (let i = 0; i < 15; i++) {
    const x = bx - 100 + ((i * 43) % 200),
      y = by + 29 + ((i * 11) % 30)
    line(c, x, y, x + 18 + ((i * 7) % 45), y, '#e4b97b38', 2)
  }
}
async function token(c: Ctx, value: string, x: number, y: number, size: number, color: string) {
  if (isFlag(value)) {
    const src = flagImage(value)
    if (src) {
      const image = new Image()
      image.src = src
      try {
        await image.decode()
        c.drawImage(image, x - size * 0.57, y - size * 0.42, size * 1.14, size * 0.84)
        return
      } catch {}
    }
    value = regionalCode(value)
  }
  if (/^\p{M}/u.test(value)) value = '◌' + value
  if (value === '‍') value = '⛓'
  if (value === '​') value = '·'
  text(c, value || '—', x, y, size, color, serif, 650, 'center', size * 1.4)
}
async function tokens(
  c: Ctx,
  values: string[],
  x: number,
  y: number,
  width: number,
  size: number,
  color = ink,
) {
  if (!values.length) {
    text(c, '—', x + width / 2, y, size, color, serif, 500, 'center')
    return
  }
  const cell = Math.min(size * 1.45, width / values.length)
  for (const [i, value] of values.entries())
    await token(
      c,
      value,
      x + width / 2 + (i - (values.length - 1) / 2) * cell,
      y,
      Math.min(size, cell * 0.82),
      color,
    )
}
type PreviewRow = { label: string; start: string[]; goal: string[] }
function previewRows(stage: Stage): PreviewRow[] {
  if (stage.fleet)
    return stage.fleet.piers.map((p) => ({ label: pierName(p), start: p.start, goal: p.goal }))
  if (stage.cable)
    return stage.cable.lines.map((p) => ({
      label: p.encoding + ' · ' + p.width + (p.form ? ' · ' + p.form : ''),
      start: glyphs(p.start),
      goal: glyphs(p.goal),
    }))
  if (stage.bunting)
    return stage.bunting.views.map((v) => ({
      label: v.name,
      start: observe([...stage.bunting!.start], v).flags ?? [],
      goal: v.flags.map((f) => f ?? '•'),
    }))
  if (stage.print)
    return [{ label: 'Ticket', start: glyphs(stage.print.start), goal: glyphs(stage.print.goal) }]
  if (stage.mirror?.kind === 'direction')
    return [
      {
        label: 'Sign',
        start: [proof(stage.mirror.source, mirrorInitial(stage.mirror))],
        goal: [stage.mirror.goal],
      },
    ]
  if (stage.mirror?.kind === 'wrap') {
    const spec = stage.mirror
    return spec.widths.map((w, i) => ({
      label: w + ' columns',
      start: wrap(mirrorInitial(spec)[0], w),
      goal: spec.goal[i],
    }))
  }
  return []
}
async function puzzlePreview(c: Ctx, stage: Stage) {
  text(c, 'DEPARTURE', 310, 742, 24, ink, sans, 700, 'center')
  text(c, 'GOLD TARGET', 790, 742, 24, gold, sans, 700, 'center')
  line(c, 70, 766, 1010, 766, '#c7ab79', 2)
  if (!stage.fleet && !stage.cable && !stage.bunting && !stage.print && !stage.mirror) {
    for (const [side, left] of [70, 550].entries()) {
      const points = stage.docks.map((d) => [left + 95 + d.x * 122, 815 + d.y * 86])
      for (const [a, b, kind] of stage.routes) {
        const route = routeGeometry(
          points.map(([x, y]) => ({ x, y })),
          a,
          b,
          38,
        )
        c.strokeStyle = '#8fa6a0'
        c.lineWidth = 3
        c.setLineDash(kind === 'swell' ? [6, 5] : [])
        c.stroke(new Path2D(route.path))
        c.setLineDash([])
        if (kind === 'swell')
          text(c, '≈', route.center.x, route.center.y, 24, ink, serif, 750, 'center')
        if (kind === 'oneway') {
          const pa = points[a],
            pb = points[b]
          c.save()
          c.translate(route.center.x, route.center.y)
          c.rotate(Math.atan2(pb[1] - pa[1], pb[0] - pa[0]))
          text(c, '→', 0, 0, 23, ink, serif, 750, 'center')
          c.restore()
        }
      }
      for (const [i, d] of stage.docks.entries()) {
        const [x, y] = points[i]
        circle(c, x, y, 31, side ? '#f0d294' : '#e1e0c9')
        const val = side ? d.goal : d.start
        if (val) await token(c, val, x, y, 36, ink)
      }
    }
    return
  }
  const rows = previewRows(stage)
  const rowHeight = stage.mirror
    ? rows.length === 1
      ? 200
      : 130
    : rows.length === 1
      ? 140
      : Math.min(98, 280 / rows.length)
  for (const [i, r] of rows.entries()) {
    const y = 790 + i * rowHeight
    text(c, r.label, 540, y, 21, '#687a73', sans, 650, 'center')
    if (stage.mirror) {
      const show = (v: string[], x: number, color: string) =>
        v.forEach((s, j) =>
          text(
            c,
            s,
            x,
            y + 30 + j * Math.min(25, (rowHeight - 36) / Math.max(1, v.length - 1)),
            23,
            color,
            serif,
            600,
            'center',
            430,
          ),
        )
      show(r.start, 310, ink)
      show(r.goal, 790, gold)
    } else {
      await tokens(c, r.start, 78, y + 37, 455, 44, ink)
      await tokens(c, r.goal, 550, y + 37, 455, 44, gold)
    }
  }
  if (stage.print)
    text(
      c,
      'INK · ' + stage.print.dies.map((d) => d.kind.toUpperCase() + ' ×' + d.uses).join('    '),
      540,
      960,
      24,
      ink,
      sans,
      650,
      'center',
      940,
    )
}
function drawQR(c: Ctx, url: string, reading: boolean, limit = 232, label?: string) {
  if (!url) return
  const qr = QRCode.create(url, { errorCorrectionLevel: 'Q' }),
    size = qr.modules.size,
    scale = Math.floor(limit / (size + 12)),
    outer = (size + 12) * scale
  const x = 1010 - outer,
    y = H - 56 - outer
  c.fillStyle = '#fff'
  c.fillRect(x, y, outer, outer)
  c.fillStyle = '#101a20'
  for (let row = 0; row < size; row++)
    for (let col = 0; col < size; col++)
      if (qr.modules.get(row, col))
        c.fillRect(x + (col + 6) * scale, y + (row + 6) * scale, scale, scale)
  text(
    c,
    label ?? (reading ? 'SCAN TO READ' : 'SCAN TO PLAY'),
    x + outer / 2,
    y - 19,
    18,
    ink,
    sans,
    750,
    'center',
  )
}
export async function renderPostcard(canvas: HTMLCanvasElement, card: Postcard, url: string) {
  canvas.width = W
  canvas.height = H
  const c = canvas.getContext('2d')!
  c.fillStyle = paper
  c.fillRect(0, 0, W, H)
  if (card.kind === 'special') {
    await printSpecial(c, card)
    if (url) text(c, new URL(url).host, 70, 1284, 22, '#697f76', sans, 500, 'left', 650)
    else text(c, 'Offline copy', 70, 1284, 22, '#697f76', sans, 500)
    drawQR(c, url, false, 196, 'SCAN TO DISCOVER')
    return
  }
  const stage = stageForCard(card),
    chapter = chapterForCard(card)
  const final = card.id === 'crossing' || card.id === 'all-stops'
  const stop = stage ?? chapter?.stops.at(-1)
  const progress = final ? 1 : stop ? storyProgress(stages.indexOf(stop)) : 0
  try {
    const artwork = await printCoast(
      progress,
      final,
      chapter?.expertOf ?? chapter?.name ?? 'Fleet',
      W,
      354,
    )
    c.drawImage(artwork, 0, 0, W, 354)
  } catch {
    scene(c, progress, final)
  }
  text(c, 'UNICODD', 58, 42, 26, '#ffecd2', sans, 800)
  text(c, 'THE NIGHT CROSSING', 1020, 42, 21, '#ffecd2', sans, 650, 'right')
  c.strokeStyle = '#bf9860'
  c.lineWidth = 2
  c.strokeRect(32, 374, W - 64, H - 406)
  const kind =
    card.kind === 'voyage'
      ? 'VOYAGE POSTCARD'
      : card.kind === 'challenge'
        ? 'EXPERT CHALLENGE'
        : 'FROM THE LOGBOOK'
  text(c, kind, 68, 415, 25, gold, sans, 750)
  text(c, cardTitle(card), 68, 483, 66, ink, serif, 500, 'left', 944)
  line(c, 70, 532, 1010, 532, '#c7ab79', 2)
  if (card.kind === 'challenge' && stage) {
    text(c, chapter?.expertOf ?? 'Expert', 70, 575, 29, ink, sans, 600)
    text(c, String(card.moves ?? '—'), 80, 653, 78, ink, serif, 650)
    text(c, 'MOVES', 220, 656, 26, gold, sans, 700)
    text(c, 'OPTIMAL  ' + (minimums[card.id] ?? '—'), 1005, 655, 31, ink, sans, 700, 'right')
    await puzzlePreview(c, stage)
  } else if (card.kind === 'knowledge' && stage) {
    const detail = logbookCards[stage.name]
    text(c, chapter?.name ?? '', 70, 572, 25, ink, sans, 650)
    const [left, operation, right] = detail.plate
    try {
      const index = chapter?.stops.indexOf(stage) ?? 0
      const plate = await printLogbookPlate(detail.plate, chapter?.name ?? '', index)
      c.drawImage(plate, 70, 586, 940, 172)
    } catch {
      // Native browser shaping is preferable; retain a readable vector fallback.
      const operand = async (value: string, x: number) => {
        c.fillStyle = '#fff1d5'
        c.fillRect(x, 615, 382, 86)
        c.strokeStyle = '#b7a071'
        c.lineWidth = 2
        c.strokeRect(x, 615, 382, 86)
        if (/\p{Regional_Indicator}/u.test(value)) await tokens(c, glyphs(value), x, 658, 382, 47)
        else text(c, value, x + 191, 658, 48, ink, serif, 600, 'center', 358)
      }
      await operand(left, 70)
      text(c, operation, 540, 658, 26, gold, sans, 750, 'center', 152)
      await operand(right, 628)
    }
    let y = 766
    y += para(c, stage.fact ?? '', 74, y, 932, 32, ink, serif, 550)
    y += 20
    para(c, detail.note, 74, y, 932, 24, '#415c5c', sans, 500)
  } else {
    const count =
      card.id === 'all-stops'
        ? stages.length
        : card.id === 'crossing'
          ? storyChapters.filter((c) => !c.requires).reduce((n, c) => n + c.stops.length, 0)
          : (chapter?.stops.length ?? 0)
    text(c, 'COMPLETED', 70, 582, 28, gold, sans, 750)
    text(c, String(count), 75, 692, 131, ink, serif, 500)
    text(c, 'STOPS', 235, 709, 32, ink, sans, 700)
    const caption = final
      ? card.id === 'all-stops'
        ? 'Every route, every passage.'
        : 'Across the night, into the morning.'
      : 'The ' + (chapter?.expertOf ?? chapter?.name ?? '') + ' passage is charted.'
    para(c, caption, 74, 800, 935, 42, ink, serif, 500)
    const stations = final
      ? storyChapters.filter((c) => !c.requires).map((c) => c.name)
      : Array.from({ length: count }, (_, i) => String(i + 1))
    const step = Math.min(120, 860 / Math.max(1, stations.length - 1)),
      start = 540 - ((stations.length - 1) * step) / 2
    line(c, start, 968, start + (stations.length - 1) * step, 968, '#779c93', 3)
    stations.forEach((name, i) => {
      const x = start + i * step
      circle(c, x, 968, 15, '#255c58')
      text(c, '✓', x, 968, 20, paper, sans, 750, 'center')
      text(c, name, x, 1008, 18, ink, sans, 650, 'center', step - 5)
    })
  }
  line(c, 70, 1038, 1010, 1038, '#c7ab79', 2)
  text(
    c,
    card.kind === 'challenge' ? 'Can you beat my crossing?' : 'A keepsake from the voyage.',
    70,
    1108,
    36,
    ink,
    serif,
    600,
    'left',
    680,
  )
  if (card.date) text(c, card.date, 72, 1160, 24, '#6f7769', sans, 550)
  text(c, 'UNICODD  ·  THE NIGHT CROSSING', 70, 1248, 23, ink, sans, 750, 'left', 650)
  if (url) text(c, new URL(url).host, 70, 1284, 22, '#697f76', sans, 500, 'left', 650)
  else text(c, 'Offline copy', 70, 1284, 22, '#697f76', sans, 500)
  drawQR(c, url, card.kind === 'knowledge')
}
