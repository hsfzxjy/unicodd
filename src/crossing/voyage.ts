import { initial, move, solved, type Board, type Normalize, type Stage } from './rules'

type Step = [number, number]
type Log = { steps: Step[]; cursor: number; frames: Board[]; proof?: Step[] }
const key = 'unicodd.crossing.v1'

export function voyage(stages: Stage[], norm: Normalize) {
  const logs: Log[] = stages.map((stage) => ({ steps: [], cursor: 0, frames: [initial(stage)] }))
  const state = { current: -1, unlocked: 0, logs }
  const chart = JSON.stringify(stages.map(({ docks, routes }) => [docks, routes]))
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (saved?.chart !== chart || !Array.isArray(saved.logs)) return state
    for (const [i, log] of logs.entries()) {
      const source = saved.logs[i]
      if (!Array.isArray(source?.steps) || source.steps.length > 10000) break
      for (const step of source.steps) {
        if (!Array.isArray(step) || step.length !== 2 || !step.every(Number.isInteger)) break
        const result = move(stages[i], log.frames.at(-1)!, step[0], step[1], norm)
        if ('error' in result) break
        log.steps.push([step[0], step[1]])
        log.frames.push(result.board)
      }
      if (Number.isInteger(source.cursor))
        log.cursor = Math.max(0, Math.min(log.steps.length, source.cursor))
      if (i >= saved.unlocked || !Array.isArray(source.proof) || source.proof.length > 10000) break
      let board = initial(stages[i])
      for (const step of source.proof) {
        if (!Array.isArray(step) || step.length !== 2 || !step.every(Number.isInteger)) return state
        const result = move(stages[i], board, step[0], step[1], norm)
        if ('error' in result) return state
        board = result.board
      }
      if (!solved(stages[i], board, norm)) break
      log.proof = source.proof
      state.unlocked++
    }
    if (Number.isInteger(saved.current) && saved.current >= 0 && saved.current <= state.unlocked) {
      state.current = saved.current
    }
  } catch {
    // Storage may be disabled or a previous save may be malformed.
  }
  return state
}

export function save(state: ReturnType<typeof voyage>, stages: Stage[]) {
  const chart = JSON.stringify(stages.map(({ docks, routes }) => [docks, routes]))
  try {
    localStorage.setItem(
      key,
      JSON.stringify({
        chart,
        current: state.current,
        unlocked: state.unlocked,
        logs: state.logs.map(({ steps, cursor, proof }) => ({ steps, cursor, proof })),
      }),
    )
  } catch {
    // Keep the current voyage playable even when persistent storage is unavailable.
  }
}
