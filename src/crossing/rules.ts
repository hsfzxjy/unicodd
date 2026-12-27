import { unpairedSurrogate } from '../lib/unicode.ts'
import type { Result } from '../types.ts'

export type Dock = {
  x: number
  y: number
  start?: string
  goal?: string
  kind?: 'press' | 'split'
}
export type Route = [number, number, ('swell' | 'oneway')?]
export type Stage = {
  name: string
  radio: string
  reply: string
  instruction?: string
  docks: Dock[]
  routes: Route[]
}
export type Board = string[]
export type Normalize = (text: string, form: 'NFC' | 'NFD') => string

export async function loadNormalizer(): Promise<Normalize> {
  const wasm = await import('../lib/wasm/pkg/unicodd_core.js')
  await wasm.default()
  const encoder = new TextEncoder()
  return (text, form) => {
    const offset = unpairedSurrogate(text)
    if (offset !== undefined) throw new Error(`Unpaired surrogate at UTF-16 offset ${offset}.`)
    const result: Result<string> = JSON.parse(wasm.normalize_text(encoder.encode(text), form))
    if (!result.ok || typeof result.value !== 'string') {
      throw new Error('The Unicode engine could not normalize this text.')
    }
    return result.value
  }
}

export function initial(stage: Stage): Board {
  return stage.docks.map((dock) => dock.start ?? '')
}

export function cargo(text: string): string {
  return [...text].at(-1) ?? ''
}

export function isMark(s: string): boolean {
  return /^\p{Mark}$/u.test(s)
}

export function matched(text: string, goal: string, norm: Normalize): boolean {
  return text === goal || (!!text && !!goal && norm(text, 'NFC') === norm(goal, 'NFC'))
}

export function solved(stage: Stage, board: Board, norm: Normalize): boolean {
  return (
    board.length === stage.docks.length &&
    stage.docks.every((dock, i) => matched(board[i], dock.goal ?? '', norm))
  )
}

export function move(
  stage: Stage,
  board: Board,
  from: number,
  to: number,
  norm: Normalize,
): { board: Board; piece: string } | { error: string } {
  const route = stage.routes.find(([a, b]) => (a === from && b === to) || (b === from && a === to))
  if (!route) return { error: 'No route between these docks.' }
  if (route[2] === 'oneway' && route[0] !== from)
    return { error: 'The current runs the other way.' }
  const piece = cargo(board[from])
  if (!piece) return { error: 'This dock is empty.' }
  if (isMark(piece)) {
    if (route[2] === 'swell') return { error: 'Loose marks can’t cross the swell.' }
  } else if (board[to]) {
    return { error: 'A new base needs an empty dock.' }
  }
  const arrival = board[to] + piece
  const parts = norm(arrival, 'NFD')
  if ([...parts].length > 3) return { error: 'This dock can hold only three parts.' }
  const next = board.slice()
  next[from] = board[from].slice(0, -piece.length)
  const kind = stage.docks[to].kind
  next[to] = kind === 'split' ? parts : kind === 'press' ? norm(arrival, 'NFC') : arrival
  return { board: next, piece }
}

export function validateStage(stage: Stage, norm: Normalize): void {
  const starts: string[] = []
  const goals: string[] = []
  const fail = (message: string): never => {
    throw new Error(`${stage.name}: ${message}`)
  }
  for (const [i, dock] of stage.docks.entries()) {
    if (!Number.isFinite(dock.x) || !Number.isFinite(dock.y)) fail(`Invalid position at dock ${i}.`)
    if (dock.kind !== undefined && dock.kind !== 'press' && dock.kind !== 'split') {
      fail(`Invalid kind at dock ${i}.`)
    }
    for (const [text, inventory] of [
      [dock.start, starts],
      [dock.goal, goals],
    ] as const) {
      if (text === undefined) continue
      if (typeof text !== 'string' || unpairedSurrogate(text) !== undefined) {
        fail(`Invalid text at dock ${i}.`)
      }
      const parts = [...norm(text, 'NFD')]
      if (parts.length > 3 || parts.slice(1).some((part) => !isMark(part))) {
        fail(`Invalid stack at dock ${i}.`)
      }
      inventory.push(...parts)
    }
  }
  if (!goals.length || starts.sort().join('') !== goals.sort().join('')) {
    fail('Starting and target inventories must contain the same parts.')
  }
  const edges = new Set<string>()
  for (const [a, b, kind] of stage.routes) {
    if (
      !Number.isInteger(a) ||
      !Number.isInteger(b) ||
      !stage.docks[a] ||
      !stage.docks[b] ||
      a === b
    ) {
      fail('A route must connect two different docks.')
    }
    if (kind !== undefined && kind !== 'swell' && kind !== 'oneway') fail('Invalid route kind.')
    const edge = `${Math.min(a, b)}-${Math.max(a, b)}`
    if (edges.has(edge)) fail(`Duplicate route ${edge}.`)
    edges.add(edge)
  }
}
