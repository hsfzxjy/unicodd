import { boardKind, initial, move, solved, type Board, type Normalize, type Stage } from './rules'

import type { Chapter } from './stages.ts'
import { legacyVersions } from './legacyStages.ts'

type Step = [number, number]
type Log = {
  steps: Step[]
  cursor: number
  frames: Board[]
  proof?: Step[]
  legacyProof?: Step[]
  legacyMinimum?: number
}

function completed(log: Log | undefined) {
  return !!(log?.proof || log?.legacyProof)
}
const key = 'unicodd.crossing.v3'

function signature(stage: Stage) {
  const kind = boardKind(stage)
  return kind === 'lights' ? [stage.docks, stage.routes] : [kind, stage[kind]]
}

function chartKey(stages: Stage[]) {
  return JSON.stringify(stages.map(signature))
}

function checkedProof(stage: Stage, steps: unknown, norm: Normalize): Step[] | undefined {
  if (!Array.isArray(steps) || steps.length > 10000) return
  let board = initial(stage)
  for (const step of steps) {
    if (!Array.isArray(step) || step.length !== 2 || !step.every(Number.isInteger)) return
    const result = move(stage, board, step[0], step[1], norm)
    if ('error' in result) return
    board = result.board
  }
  return solved(stage, board, norm) ? steps : undefined
}

export function available(stages: Stage[], logs: Log[], index: number, chapters: Chapter[] = []) {
  if (index === stages.length) {
    const home = chapters.find((chapter) => chapter.name === 'Fleet')?.stops.at(-1) ?? stages.at(-1)
    return !!home && completed(logs[stages.indexOf(home)])
  }
  const stage = stages[index]
  if (!stage) return false
  const previous = stages[index - 1]
  const chapter = chapters.find((chapter) => chapter.stops.includes(stage))
  if (!chapter)
    return !previous || boardKind(previous) !== boardKind(stage) || completed(logs[index - 1])
  if (chapter.stops[0] !== stage) return completed(logs[index - 1])
  return Object.entries(chapter.requires ?? {}).every(([name, count]) => {
    const port = chapters.find((chapter) => chapter.name === name)
    return port && port.stops.slice(0, count).every((stop) => completed(logs[stages.indexOf(stop)]))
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
    const completedStops = chapter.stops.filter((_, i) => completed(logs[start + i]))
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
  const state = { current: -1, lastPlayed: -1, logs }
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
    const savedLast = Number.isInteger(saved.lastPlayed) ? saved.lastPlayed : saved.current
    let lastPlayed = -1
    for (const [i, log] of logs.entries()) {
      const versions = legacyVersions(stages[i].name)
      let oldIndex = previousIndexes.get(JSON.stringify(chart[i]))?.shift()
      let oldBoard: (typeof versions)[number] | undefined
      if (oldIndex === undefined) {
        for (const version of versions) {
          oldIndex = previousIndexes.get(JSON.stringify(signature(version.stage)))?.shift()
          if (oldIndex !== undefined) {
            oldBoard = version
            break
          }
        }
      }
      if (oldIndex === undefined) continue
      if (oldIndex === saved.current) current = i
      if (oldIndex === savedLast) lastPlayed = i
      const source = saved.logs[oldIndex]
      if (
        !available(stages, logs, i, chapters) ||
        !Array.isArray(source?.steps) ||
        source.steps.length > 10000
      )
        continue
      // A changed puzzle starts fresh. Its old verified completion still unlocks
      // subsequent stops, but is never treated as a solution to the new board.
      if (oldBoard) {
        log.legacyProof = checkedProof(oldBoard.stage, source.proof, norm)
        if (log.legacyProof) log.legacyMinimum = oldBoard.minimum
      }
      if (!log.legacyProof && source.legacyProof) {
        // Prefer the saved edition when it still verifies. Old saves had no edition
        // marker; their proof can be checked against each known historical board.
        const ordered = [...versions].sort(
          (a, b) =>
            Number(b.minimum === source.legacyMinimum) - Number(a.minimum === source.legacyMinimum),
        )
        for (const version of ordered) {
          const proof = checkedProof(version.stage, source.legacyProof, norm)
          if (proof) {
            log.legacyProof = proof
            log.legacyMinimum = version.minimum
            break
          }
        }
      }
      if (oldBoard) continue
      for (const step of source.steps) {
        if (!Array.isArray(step) || step.length !== 2 || !step.every(Number.isInteger)) break
        const result = move(stages[i], log.frames.at(-1)!, step[0], step[1], norm)
        if ('error' in result) break
        log.steps.push([step[0], step[1]])
        log.frames.push(result.board)
      }
      if (Number.isInteger(source.cursor))
        log.cursor = Math.max(0, Math.min(log.steps.length, source.cursor))
      log.proof = checkedProof(stages[i], source.proof, norm)
    }
    if (available(stages, logs, current, chapters)) {
      state.current = current
    }
    // The cover is a view, not a stop. Restore the most recent real stop
    // using the same verified signature mapping as the voyage itself.
    if (state.current >= 0 && state.current < stages.length) state.lastPlayed = state.current
    else if (lastPlayed >= 0 && available(stages, logs, lastPlayed, chapters))
      state.lastPlayed = lastPlayed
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
        lastPlayed:
          state.current >= 0 && state.current < stages.length ? state.current : state.lastPlayed,
        logs: state.logs.map(({ steps, cursor, proof, legacyProof, legacyMinimum }) => ({
          steps,
          cursor,
          proof,
          legacyProof,
          legacyMinimum,
        })),
      }),
    )
  } catch {
    // Keep the current voyage playable even when persistent storage is unavailable.
  }
}
