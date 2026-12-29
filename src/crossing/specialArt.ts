import { printCoast } from './postcardCoast'
import { specialCard, type Postcard } from './postcards'

type Pen = CanvasRenderingContext2D
const W = 1080
const gold = '#dbbb7c'
const cream = '#fff0d1'

function type(
  c: Pen,
  value: string,
  x: number,
  y: number,
  size: number,
  color: string,
  face = 'Georgia',
  weight = 500,
  align: CanvasTextAlign = 'center',
  maximum = 950,
) {
  c.font = weight + ' ' + size + 'px ' + face + ', serif'
  c.textAlign = align
  c.textBaseline = 'middle'
  c.fillStyle = color
  c.fillText(value, x, y, maximum)
}
function path(c: Pen, d: string, fill?: string, stroke?: string, width = 2) {
  const shape = new Path2D(d)
  if (fill) {
    c.fillStyle = fill
    c.fill(shape)
  }
  if (stroke) {
    c.strokeStyle = stroke
    c.lineWidth = width
    c.stroke(shape)
  }
}
function segment(c: Pen, x: number, y: number, u: number, v: number, color: string, width = 1) {
  c.strokeStyle = color
  c.lineWidth = width
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(u, v)
  c.stroke()
}
function disc(c: Pen, x: number, y: number, r: number, fill?: string, stroke?: string, width = 1) {
  c.beginPath()
  c.arc(x, y, r, 0, 2 * Math.PI)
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
function square(c: Pen, x: number, y: number, w: number, h: number, fill: string) {
  c.fillStyle = fill
  c.fillRect(x, y, w, h)
}
function gradient(c: Pen, y: number, h: number, colors: string[]) {
  const g = c.createLinearGradient(0, y, 0, y + h)
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color))
  c.fillStyle = g
  c.fillRect(0, y, W, h)
}
function compass(c: Pen, x: number, y: number, r: number, color: string) {
  c.save()
  c.translate(x, y)
  c.scale(r / 40, r / 40)
  disc(c, 0, 0, 30, undefined, color, 1.1)
  path(c, 'M0 -40L7 -7 40 0 7 7 0 40 -7 7 -40 0 -7 -7Z', undefined, color, 1.5)
  path(c, 'M0 -40V0L7 -7ZM40 0H0L7 7ZM0 40V0L-7 7ZM-40 0H0L-7 -7Z', color)
  c.restore()
}
function frame(c: Pen, color: string, lower?: string) {
  if (lower) {
    const edge = c.createLinearGradient(0, 0, 0, 1048)
    edge.addColorStop(0, color)
    edge.addColorStop(0.47, color)
    edge.addColorStop(0.7, lower)
    edge.addColorStop(1, lower)
    c.strokeStyle = edge
  } else c.strokeStyle = color
  c.lineWidth = lower ? 2.6 : 2
  c.strokeRect(34, 34, W - 68, 1014)
  c.lineWidth = lower ? 1.6 : 1
  c.strokeRect(46, 46, W - 92, 990)
  for (const [x, y, sx, sy] of [
    [58, 58, 1, 1],
    [1022, 58, -1, 1],
    [58, 1024, 1, -1],
    [1022, 1024, -1, -1],
  ]) {
    c.save()
    c.translate(x, y)
    c.scale(sx, sy)
    path(
      c,
      'M0 42V0H42M8 30V8H30M12 12L28 28',
      undefined,
      lower && y > 500 ? lower : color,
      lower ? 2 : 1.5,
    )
    c.restore()
  }
}
function stars(c: Pen, count: number, width: number, height: number, seed = 732) {
  for (let i = 0; i < count; i++) {
    seed = (seed * 16807) % 2147483647
    const x = seed % width
    seed = (seed * 16807) % 2147483647
    const y = seed % height
    disc(c, x + 45, y + 60, i % 11 === 0 ? 2.4 : 1.1, i % 6 === 0 ? '#ffebbbba' : '#d2d7de78')
  }
}
function glow(c: Pen, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(1, '#ffffff00')
  c.fillStyle = g
  c.fillRect(x - r, y - r, r * 2, r * 2)
}
function ripples(c: Pen, y: number, color: string, seed = 39) {
  for (let i = 0; i < 90; i++) {
    seed = (seed * 16807) % 2147483647
    const x = (seed % 940) + 70
    seed = (seed * 16807) % 2147483647
    const row = y + (seed % 210)
    segment(c, x, row, Math.min(1005, x + 10 + ((i * 23) % 110)), row, color, i % 7 === 0 ? 2 : 1)
  }
}
function sail(c: Pen, x: number, y: number, scale: number, fill: string, stroke: string) {
  c.save()
  c.translate(x, y)
  c.scale(scale, scale)
  path(c, 'M0 -132V0M-6 -121L-83 -14H-6ZM7 -106L69 -14H7Z', fill, stroke, 1.6)
  path(c, 'M-93 0H96L70 25H-68Z', fill, stroke, 1.6)
  segment(c, -40, 34, 48, 34, stroke, 1.4)
  c.restore()
}
async function coast(
  c: Pen,
  progress: number,
  final: boolean,
  height: number,
  extras?: { ghost?: boolean; veteran?: boolean },
) {
  try {
    c.drawImage(await printCoast(progress, final, 'Fleet', W, height, extras), 0, 0, W, height)
  } catch {
    gradient(
      c,
      0,
      height,
      final ? ['#536b89', '#e6a57e', '#284d5a'] : ['#101b36', '#687487', '#1e4c5b'],
    )
    ripples(c, height - 215, '#d6dbca33')
  }
}
function intro(c: Pen, mark: string, color: string) {
  type(c, 'U N I C O D D', 540, 82, 24, color, 'system-ui', 750)
  type(c, 'RARE DISCOVERY  /  ' + mark, 540, 124, 20, color, 'system-ui', 600)
}
function ledger(c: Pen) {
  gradient(c, 0, 1100, ['#37291f', '#785439', '#402f27'])
  frame(c, '#dab982')
  intro(c, 'I', gold)
  type(c, 'The unlisted berth', 540, 214, 72, cream)
  segment(c, 162, 267, 918, 267, '#c19b644e', 2)
  // A harbour clerk's open, gilt-edged ledger.
  c.save()
  c.shadowColor = '#110d0b99'
  c.shadowBlur = 35
  c.shadowOffsetY = 25
  path(
    c,
    'M138 363Q340 314 540 378Q740 314 942 363L929 768Q740 728 540 789Q340 728 151 768Z',
    '#362820',
    '#b49560',
    5,
  )
  c.restore()
  path(c, 'M160 345Q352 307 540 377L540 763Q348 693 160 739Z', '#f4ddb1', '#cba170', 3)
  path(c, 'M540 377Q728 307 920 345V739Q732 693 540 763Z', '#fff0d1', '#cba170', 3)
  path(c, 'M540 377Q522 400 526 753L540 763Z', '#c2a477')
  type(c, 'HARBOUR REGISTER', 350, 395, 20, '#795435', 'system-ui', 700)
  type(c, 'LATE ARRIVALS', 740, 395, 20, '#795435', 'system-ui', 700)
  for (let i = 0; i < 6; i++) {
    segment(c, 185, 443 + i * 43, 505, 467 + i * 43, '#8d714e5c')
    segment(c, 566, 467 + i * 43, 894, 443 + i * 43, '#8d714e5c')
  }
  type(c, '09', 225, 472, 30, '#61432c', 'Georgia', 600)
  type(c, '010', 225, 521, 30, '#61432c', 'Georgia', 600)
  type(c, '11', 225, 570, 30, '#61432c', 'Georgia', 600)
  for (let i = 0; i < 3; i++) {
    // Separate glyphs in the register, not a copy of any solution steps.
    c.save()
    c.translate(290, 466 + i * 48)
    path(c, 'M0 0H110L92 18H20Z', '#426367')
    path(c, 'M24 -4H76V-19H44V-33H56V-19H76', '#a38861')
    c.restore()
  }
  compass(c, 745, 551, 86, '#8b7250')
  type(c, 'ACCOUNTED FOR', 740, 660, 20, '#7e4738', 'system-ui', 700)
  for (let i = 0; i < 3; i++) segment(c, 700, 694 + i * 7, 835 - i * 20, 694 + i * 7, '#9c705d99')
  disc(c, 871, 744, 53, '#843f35', '#d59e61', 3)
  disc(c, 871, 744, 41, undefined, '#d59e61', 1)
  type(c, 'U', 871, 744, 43, '#e8c68d', 'Georgia', 700)
  type(c, 'A last entry in the ledger.', 540, 882, 43, cream, 'Georgia', 500)
  type(c, 'KEPT IN THE MARGINS', 540, 949, 20, gold, 'system-ui', 700)
}
async function phantom(c: Pen) {
  gradient(c, 0, 1100, ['#11243a', '#355567', '#101f34'])
  await coast(c, 0.72, false, 670, { ghost: true })
  // The unknown sail emerges in a misty second plane.
  const haze = c.createLinearGradient(0, 490, 0, 950)
  haze.addColorStop(0, '#172d4100')
  haze.addColorStop(0.36, '#344e60')
  haze.addColorStop(1, '#142638')
  c.fillStyle = haze
  c.fillRect(0, 490, W, 610)
  rippleFog(c)
  glow(c, 540, 669, 275, '#bfdae03b')
  sail(c, 540, 710, 2.0, '#b8d5d9bf', '#dcf0e9b0')
  // Low reflections beneath the fifth sail.
  for (let i = 0; i < 34; i++) {
    const y = 772 + i * 3.2,
      shift = Math.sin(i * 1.7) * 52,
      w = 116 * (1 - i / 40)
    segment(c, 540 + shift - w, y, 540 + shift + w, y, '#b5d8d859', i % 4 === 0 ? 3 : 1)
  }
  frame(c, '#b7ccce')
  intro(c, 'II', '#deefed')
  type(c, 'The fifth sail', 540, 922, 76, '#e5eeeb')
  type(c, 'Four names. Five sails.', 540, 1004, 34, '#b7d5d7')
}
function rippleFog(c: Pen) {
  for (let i = 0; i < 14; i++) {
    const y = 564 + i * 18
    const fog = c.createLinearGradient(90, y, 990, y)
    fog.addColorStop(0, '#a2bfc600')
    fog.addColorStop(0.45, '#a2bfc625')
    fog.addColorStop(1, '#a2bfc600')
    c.fillStyle = fog
    c.fillRect(0, y, 1080, 5 + (i % 6))
  }
  ripples(c, 665, '#b9ccd828')
}
function signal(c: Pen) {
  gradient(c, 0, 1100, ['#0c162d', '#25354d', '#183c4a', '#0c1c30'])
  stars(c, 140, 990, 550)
  glow(c, 540, 360, 180, '#ffe4a35e')
  // Close-up lighthouse: the same red and cream palette as the harbour.
  c.save()
  c.filter = 'blur(13px)'
  const beam = c.createLinearGradient(540, 355, 110, 620)
  beam.addColorStop(0, '#ffe3a69c')
  beam.addColorStop(1, '#ffe3a600')
  c.fillStyle = beam
  c.beginPath()
  c.moveTo(540, 355)
  c.lineTo(56, 622)
  c.lineTo(56, 498)
  c.closePath()
  c.fill()
  const reverse = c.createLinearGradient(540, 355, 970, 620)
  reverse.addColorStop(0, '#ffe3a65e')
  reverse.addColorStop(1, '#ffe3a600')
  c.fillStyle = reverse
  c.beginPath()
  c.moveTo(540, 355)
  c.lineTo(1024, 500)
  c.lineTo(1024, 625)
  c.closePath()
  c.fill()
  c.restore()
  path(
    c,
    'M265 759L330 712 391 726 436 683 627 683 700 713 751 707 814 759 735 783 655 771 570 794 438 776 337 792Z',
    '#152d3d',
    '#405461',
    2,
  )
  path(c, 'M486 402H594L631 711H449Z', '#e8c59a', '#c5ae8d', 3)
  path(c, 'M485 403H595L604 486H476ZM465 572H615L625 653H455Z', '#a74f43')
  path(c, 'M561 403H594L631 711H578Z', '#3b39494c')
  path(c, 'M520 441H548V481H520ZM517 552H541V589H517ZM513 666Q540 634 561 666V711H513Z', '#253849')
  path(c, 'M474 384H607L596 410H485Z', '#37495a')
  path(c, 'M488 329H592V384H488Z', '#ffdc8c', '#f3bd7b', 3)
  glow(c, 540, 355, 95, '#ffe19f85')
  path(c, 'M492 329V384M523 329V384M557 329V384M588 329V384', undefined, '#353d48', 7)
  path(c, 'M474 328L540 286L606 328Z', '#953f37', '#dab17f', 3)
  segment(c, 540, 286, 540, 267, '#e7bd79', 3)
  ripples(c, 780, '#a7bdc52d')
  frame(c, gold)
  intro(c, 'III', gold)
  type(c, 'A light for Nell', 540, 204, 78, cream)
  // A separate dot-and-dash inscription, not a gameplay instruction.
  const code = ['-.', '.', '.-..', '.-..']
  const widths = code.map((v) => [...v].reduce((n, m) => n + (m === '-' ? 49 : 13) + 13, 0))
  let x = 540 - (widths.reduce((n, m) => n + m, 0) + 3 * 30) / 2
  code.forEach((letter, i) => {
    for (const mark of letter) {
      const width = mark === '-' ? 49 : 13
      if (mark === '.') disc(c, x + 6.5, 924, 6.5, gold)
      else {
        c.lineCap = 'round'
        segment(c, x + 6, 924, x + width - 6, 924, gold, 13)
        c.lineCap = 'butt'
      }
      x += width + 13
    }
    if (i < 3) x += 30
  })
  type(c, 'Some messages need no words.', 540, 988, 34, cream)
}
async function morning(c: Pen) {
  gradient(c, 0, 1100, ['#5c5f79', '#d49b79', '#f6d5a4', '#ba7960'])
  await coast(c, 1, true, 650, { veteran: true })
  const g = c.createLinearGradient(0, 520, 0, 865)
  g.addColorStop(0, '#c18b6800')
  g.addColorStop(0.36, '#ebbb8d')
  g.addColorStop(1, '#f3d3a1')
  c.fillStyle = g
  c.fillRect(0, 520, W, 580)
  const color = '#704b42'
  frame(c, '#ead2a0', '#9b6547')
  intro(c, 'IV', '#fff2c7')
  // A double-winged sun medallion marks the complete watch.
  disc(c, 540, 766, 108, '#f6d5a4', '#a56b54', 2)
  disc(c, 540, 766, 83, undefined, '#ba805b', 1.5)
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2
    segment(
      c,
      540 + Math.cos(a) * 115,
      766 + Math.sin(a) * 115,
      540 + Math.cos(a) * 132,
      766 + Math.sin(a) * 132,
      '#96694e',
      i % 3 === 0 ? 3 : 1.6,
    )
  }
  path(
    c,
    'M454 759Q494 726 539 766Q582 727 624 759M514 787Q540 766 568 787Q596 767 620 787',
    undefined,
    color,
    4,
  )
  type(c, 'Beyond every star', 540, 950, 70, color)
  type(c, 'Not even the fog could hide a single light.', 540, 1013, 28, color, 'Georgia', 500)
}

export async function printSpecial(c: Pen, card: Postcard) {
  const detail = specialCard(card.id)
  if (!detail) throw Error('Unknown postcard')
  if (card.id === 'unlisted-berth') ledger(c)
  else if (card.id === 'fifth-sail') await phantom(c)
  else if (card.id === 'night-signal') signal(c)
  else await morning(c)
  square(c, 0, 1058, W, 292, cream)
  segment(c, 36, 1058, 1044, 1058, '#b99361', 2)
  type(c, 'FROM THE UNCHARTED VOYAGE', 70, 1160, 24, '#936f3e', 'system-ui', 750, 'left', 690)
  if (card.date) type(c, card.date, 70, 1200, 24, '#6b7567', 'system-ui', 550, 'left')
  type(c, 'UNICODD  /  THE NIGHT CROSSING', 70, 1248, 23, '#163a48', 'system-ui', 750, 'left', 690)
}
