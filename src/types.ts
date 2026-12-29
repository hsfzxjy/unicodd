export interface EngineError {
  code: 'invalid_input' | 'resource_limit' | 'evaluation_failure'
  message: string
  path?: string
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: EngineError }
