import { boardKind, initial, move, solved, type Board, type Normalize, type Stage } from './rules'

import type { Chapter } from './stages.ts'

type Step = [number, number]
type Log = { steps: Step[]; cursor: number; frames: Board[]; proof?: Step[] }
const key = 'unicodd.crossing.v3'

function chartKey(stages: Stage[]) {
  return JSON.stringify(
    stages.map((stage) => {
      const kind = boardKind(stage)
      return kind === 'lights' ? [stage.docks, stage.routes] : [kind, stage[kind]]
    }),
  )
}

export function available(stages: Stage[], logs: Log[], index: number, chapters: Chapter[] = []) {
  if (index === stages.length) {
    const home = chapters.find((chapter) => chapter.name === 'Fleet')?.stops.at(-1) ?? stages.at(-1)
    return !!home && !!logs[stages.indexOf(home)]?.proof
  }
  const stage = stages[index]
  if (!stage) return false
  const previous = stages[index - 1]
  const chapter = chapters.find((chapter) => chapter.stops.includes(stage))
  if (!chapter)
    return !previous || boardKind(previous) !== boardKind(stage) || !!logs[index - 1].proof
  if (chapter.stops[0] !== stage) return !!logs[index - 1].proof
  return Object.entries(chapter.requires ?? {}).every(([name, count]) => {
    const port = chapters.find((chapter) => chapter.name === name)
    return port && port.stops.slice(0, count).every((stop) => logs[stages.indexOf(stop)]?.proof)
  })
}

export type Port = Chapter & {
  start: number
  completed: number
  completedStops: Stage[]
  available: Stage[]
  unlocked: boolean
}

export function chart(
  stages: Stage[],
  logs: Log[],
  chapters: Chapter[],
  unlockAll = false,
): Port[] {
  return chapters.map((chapter) => {
    const start = chapter.stops.length ? stages.indexOf(chapter.stops[0]) : stages.length
    const stops = unlockAll
      ? chapter.stops
      : chapter.stops.filter((_, i) => available(stages, logs, start + i, chapters))
    const completedStops = chapter.stops.filter((_, i) => logs[start + i]?.proof)
    return {
      ...chapter,
      start,
      available: stops,
      unlocked: stops.length > 0,
      completed: completedStops.length,
      completedStops,
    }
  })
}

export function voyage(stages: Stage[], norm: Normalize, chapters: Chapter[] = []) {
  const logs: Log[] = stages.map((stage) => ({ steps: [], cursor: 0, frames: [initial(stage)] }))
  const state = { current: -1, logs }
  try {
    const saved = JSON.parse(
      localStorage.getItem(key) ?? localStorage.getItem('unicodd.crossing.v2') ?? 'null',
    )
    if (typeof saved?.chart !== 'string' || !Array.isArray(saved.logs)) return state
    const previous = JSON.parse(saved.chart)
    if (!Array.isArray(previous)) return state
    const chart = JSON.parse(chartKey(stages))
    const previousIndexes = new Map<string, number[]>()
    for (const [i, spec] of previous.entries()) {
      const signature = JSON.stringify(spec)
      const indexes = previousIndexes.get(signature) ?? []
      indexes.push(i)
      previousIndexes.set(signature, indexes)
    }
    let current = saved.current === previous.length ? stages.length : -1
    for (const [i, log] of logs.entries()) {
      const oldIndex = previousIndexes.get(JSON.stringify(chart[i]))?.shift()
      if (oldIndex === undefined) continue
      if (oldIndex === saved.current) current = i
      const source = saved.logs[oldIndex]
      if (
        !available(stages, logs, i, chapters) ||
        !Array.isArray(source?.steps) ||
        source.steps.length > 10000
      )
        continue
      for (const step of source.steps) {
        if (!Array.isArray(step) || step.length !== 2 || !step.every(Number.isInteger)) break
        const result = move(stages[i], log.frames.at(-1)!, step[0], step[1], norm)
        if ('error' in result) break
        log.steps.push([step[0], step[1]])
        log.frames.push(result.board)
      }
      if (Number.isInteger(source.cursor))
        log.cursor = Math.max(0, Math.min(log.steps.length, source.cursor))
      if (!Array.isArray(source.proof) || source.proof.length > 10000) continue
      let board = initial(stages[i])
      let valid = true
      for (const step of source.proof) {
        if (!Array.isArray(step) || step.length !== 2 || !step.every(Number.isInteger)) {
          valid = false
          break
        }
        const result = move(stages[i], board, step[0], step[1], norm)
        if ('error' in result) {
          valid = false
          break
        }
        board = result.board
      }
      if (!valid || !solved(stages[i], board, norm)) continue
      log.proof = source.proof
    }
    if (available(stages, logs, current, chapters)) {
      state.current = current
    }
  } catch {
    // Storage may be disabled or a previous save may be malformed.
  }
  return state
}

export function save(state: ReturnType<typeof voyage>, stages: Stage[]) {
  const chart = chartKey(stages)
  try {
    localStorage.setItem(
      key,
      JSON.stringify({
        chart,
        current: state.current,
        logs: state.logs.map(({ steps, cursor, proof }) => ({ steps, cursor, proof })),
      }),
    )
  } catch {
    // Keep the current voyage playable even when persistent storage is unavailable.
  }
}
