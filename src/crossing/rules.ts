import initWasm, { normalize_text } from '../lib/wasm/pkg/unicodd_core.js'
import { unpairedSurrogate } from '../lib/unicode.ts'
import type { Result } from '../types.ts'
import { cableInitial, cableMove, cableSolved, validateCable, type CableSpec } from './cable.ts'
import { fleetInitial, fleetMove, fleetSolved, validateFleet, type FleetSpec } from './fleet.ts'
import {
  buntingInitial,
  buntingMove,
  buntingSolved,
  validateBunting,
  type BuntingSpec,
} from './bunting.ts'
import {
  mirrorInitial,
  mirrorMove,
  mirrorSolved,
  validateMirror,
  type MirrorSpec,
} from './mirror.ts'
import { printInitial, printMove, printSolved, validatePrint, type PrintSpec } from './print.ts'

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
  fact?: string
  cable?: CableSpec
  bunting?: BuntingSpec
  mirror?: MirrorSpec
  print?: PrintSpec
  fleet?: FleetSpec
  docks: Dock[]
  routes: Route[]
}
export type Board = string[]
export type Normalize = (text: string, form: 'NFC' | 'NFD') => string

type MoveResult = { board: Board; piece: string } | { error: string }
type Mechanic<T> = {
  initial: (spec: T) => Board
  solved: (spec: T, board: Board) => boolean
  move: (spec: T, board: Board, from: number, to: number) => MoveResult
  validate: (spec: T) => void
}

function bind<T>(spec: T, rules: Mechanic<T>) {
  return {
    initial: () => rules.initial(spec),
    solved: (board: Board) => rules.solved(spec, board),
    move: (board: Board, from: number, to: number) => rules.move(spec, board, from, to),
    validate: () => rules.validate(spec),
  }
}

function mechanic(stage: Stage) {
  if (stage.cable)
    return bind(stage.cable, {
      initial: cableInitial,
      solved: cableSolved,
      move: cableMove,
      validate: validateCable,
    })
  if (stage.bunting)
    return bind(stage.bunting, {
      initial: buntingInitial,
      solved: buntingSolved,
      move: buntingMove,
      validate: validateBunting,
    })
  if (stage.mirror)
    return bind(stage.mirror, {
      initial: mirrorInitial,
      solved: mirrorSolved,
      move: mirrorMove,
      validate: validateMirror,
    })
  if (stage.print)
    return bind(stage.print, {
      initial: printInitial,
      solved: printSolved,
      move: printMove,
      validate: validatePrint,
    })
  if (stage.fleet)
    return bind(stage.fleet, {
      initial: fleetInitial,
      solved: fleetSolved,
      move: fleetMove,
      validate: validateFleet,
    })
}

const kinds = ['cable', 'bunting', 'mirror', 'print', 'fleet'] as const
export function boardKind(stage: Stage) {
  return kinds.find((kind) => stage[kind]) ?? 'lights'
}

export async function loadNormalizer(): Promise<Normalize> {
  await initWasm()
  const encoder = new TextEncoder()
  return (text, form) => {
    const offset = unpairedSurrogate(text)
    if (offset !== undefined) throw new Error(`Unpaired surrogate at UTF-16 offset ${offset}.`)
    const result: Result<string> = JSON.parse(normalize_text(encoder.encode(text), form))
    if (!result.ok || typeof result.value !== 'string') {
      throw new Error('The Unicode engine could not normalize this text.')
    }
    return result.value
  }
}

export function initial(stage: Stage): Board {
  return mechanic(stage)?.initial() ?? stage.docks.map((dock) => dock.start ?? '')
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
  const rules = mechanic(stage)
  if (rules) return rules.solved(board)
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
): MoveResult {
  const rules = mechanic(stage)
  if (rules) return rules.move(board, from, to)
  const route = stage.routes.find(([a, b]) => (a === from && b === to) || (b === from && a === to))
  if (!route) return { error: 'No route between these docks.' }
  if (route[2] === 'oneway' && route[0] !== from)
    return { error: 'The current runs the other way.' }
  const piece = cargo(board[from])
  if (!piece) return { error: 'This dock is empty.' }
  if (isMark(piece)) {
    if (route[2] === 'swell') return { error: 'Loose marks can’t cross the swell.' }
    if (board[to]) {
      if (isMark(board[to][0])) return { error: 'A loose mark needs a letter underneath.' }
      const occupied = norm(board[to], 'NFD')
      if (piece === '\u0323' ? occupied.includes('\u0323') : /[\u0300-\u0302]/u.test(occupied)) {
        return { error: piece === '\u0323' ? 'The bottom slot is full.' : 'The top slot is full.' }
      }
    }
  } else if (board[to]) {
    return { error: 'A new base needs an empty dock.' }
  }
  const arrival = board[to] + piece
  const next = board.slice()
  next[from] = board[from].slice(0, -piece.length)
  const kind = stage.docks[to].kind
  next[to] =
    kind === 'split' ? norm(arrival, 'NFD') : kind === 'press' ? norm(arrival, 'NFC') : arrival
  return { board: next, piece }
}

export function validateStage(stage: Stage, norm: Normalize): void {
  const rules = mechanic(stage)
  if (rules) {
    if (
      kinds.filter((kind) => stage[kind]).length !== 1 ||
      stage.docks.length ||
      stage.routes.length
    ) {
      throw new Error(`${stage.name}: Mixed board types.`)
    }
    return rules.validate()
  }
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
      if (
        parts.length > 3 ||
        parts.slice(1).some((part) => !isMark(part)) ||
        (parts.length > 1 && isMark(parts[0]))
      ) {
        fail(`Invalid stack at dock ${i}.`)
      }
      if (
        parts.filter((part) => part === '\u0323').length > 1 ||
        parts.filter((part) => /[\u0300-\u0302]/u.test(part)).length > 1
      ) {
        fail(`Duplicate slot at dock ${i}.`)
      }
      if (text && dock.kind && norm(text, dock.kind === 'press' ? 'NFC' : 'NFD') !== text) {
        fail(`Invalid station contents at dock ${i}.`)
      }
      inventory.push(...parts)
    }
  }
  if (!goals.length || starts.sort().join('') !== goals.sort().join('')) {
    fail('Starting and target inventories must contain the same parts.')
  }
  const alphabet = starts.join('')
  if (
    /[^AEO\u0300-\u0302\u0323]/u.test(alphabet) ||
    (/[\u0300\u0301]/u.test(alphabet) && /[\u0302\u0323]/u.test(alphabet))
  ) {
    fail('The lamp alphabet must support every top and bottom combination.')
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
