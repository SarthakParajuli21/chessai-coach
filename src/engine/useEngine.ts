import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Score } from '@/domain/evaluation'
import { isAbort, type EngineClient, type SearchUpdate } from './engineClient'
import { createStockfish } from './stockfish'

/** An engine that lives as long as the component. Its worker starts with the first search. */
export function useEngine(): EngineClient | null {
  const [engine, setEngine] = useState<EngineClient | null>(null)
  useEffect(() => {
    const client = createStockfish()
    // Created here rather than during render so that React's remounts can't leave a worker behind.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEngine(client)
    return () => {
      client.dispose()
    }
  }, [])
  return engine
}

export interface AnalysisSettings {
  depth: number
  lines: number
}

export interface LiveAnalysis {
  update: SearchUpdate | null
  running: boolean
  error: string | null
  /** The score before the last move, if that position was analyzed too. */
  previous: Score | null
  /** Starts the engine afresh and analyzes the position again. */
  restart: () => void
}

interface Position {
  gameId: string
  startFen: string
  moves: string[]
}

type State = Pick<LiveAnalysis, 'update' | 'running' | 'error'>
const idle: State = { update: null, running: false, error: null }

/** Scores from shallower searches still jump about, so they aren't compared with others. */
export const SETTLED_DEPTH = 10

const positionId = ({ gameId, startFen, moves }: Position) =>
  JSON.stringify([gameId, startFen, moves])

/** Analyzes a position as it changes. Pass null to stop. */
export function useAnalysis(
  engine: EngineClient | null,
  position: Position | null,
  { depth, lines }: AnalysisSettings,
): LiveAnalysis {
  const [attempt, setAttempt] = useState(0)
  const [scores, setScores] = useState<Record<string, Score>>({})
  const key = position ? JSON.stringify([position, depth, lines, attempt]) : null
  const [state, setState] = useState<State & { key: string | null }>({ ...idle, key: null })

  useEffect(() => {
    if (!engine || !key) return
    const [target] = JSON.parse(key) as [Position]
    const controller = new AbortController()
    engine
      .search(
        { ...target, depth, lines },
        {
          signal: controller.signal,
          onUpdate: (update) => {
            setState({ key, update, running: true, error: null })
            const score = update.lines[0]?.score
            if (score && update.depth >= SETTLED_DEPTH) {
              setScores((known) => ({ ...known, [positionId(target)]: score }))
            }
          },
        },
      )
      .then((update) => {
        setState({ key, update, running: false, error: null })
        const score = update.lines[0]?.score
        if (score) setScores((known) => ({ ...known, [positionId(target)]: score }))
      })
      .catch((error: unknown) => {
        if (isAbort(error)) return
        const message = error instanceof Error ? error.message : 'The engine failed.'
        setState({ key, update: null, running: false, error: message })
      })
    return () => {
      controller.abort()
    }
  }, [engine, key, depth, lines])

  const restart = useCallback(() => {
    engine?.restart()
    setAttempt((count) => count + 1)
  }, [engine])
  const before = position?.moves.length
    ? positionId({ ...position, moves: position.moves.slice(0, -1) })
    : null
  const previous = before ? (scores[before] ?? null) : null

  return useMemo(() => {
    // Until this position has its own result, show nothing rather than the previous one's.
    const shown = !key
      ? idle
      : state.key === key
        ? state
        : { update: null, running: true, error: null }
    return { ...shown, previous, restart }
  }, [key, state, previous, restart])
}
