import { boardKind, initial, move, solved, type Board, type Normalize, type Stage } from './rules'

type Step = [number, number]
type Log = { steps: Step[]; cursor: number; frames: Board[]; proof?: Step[] }
const key = 'unicodd.crossing.v2'

function chartKey(stages: Stage[]) {
  return JSON.stringify(
    stages.map((stage) => {
      const kind = boardKind(stage)
      return kind === 'lights' ? [stage.docks, stage.routes] : [kind, stage[kind]]
    }),
  )
}

export function available(stages: Stage[], logs: Log[], index: number) {
  if (index === stages.length) return !!logs[index - 1]?.proof
  const stage = stages[index]
  if (!stage) return false
  const previous = stages[index - 1]
  return !previous || boardKind(previous) !== boardKind(stage) || !!logs[index - 1].proof
}

export function voyage(stages: Stage[], norm: Normalize) {
  const logs: Log[] = stages.map((stage) => ({ steps: [], cursor: 0, frames: [initial(stage)] }))
  const state = { current: -1, logs }
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (typeof saved?.chart !== 'string' || !Array.isArray(saved.logs)) return state
    const previous = JSON.parse(saved.chart)
    if (!Array.isArray(previous)) return state
    const chart = JSON.parse(chartKey(stages))
    for (const [i, log] of logs.entries()) {
      const source = saved.logs[i]
      if (
        !available(stages, logs, i) ||
        JSON.stringify(previous[i]) !== JSON.stringify(chart[i]) ||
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
    if (Number.isInteger(saved.current) && available(stages, logs, saved.current)) {
      state.current = saved.current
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
