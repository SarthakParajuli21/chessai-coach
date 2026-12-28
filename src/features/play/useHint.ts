import { useEffect, useRef, useState } from 'react'
import type { Game } from '@/domain/game'
import { isAbort, type EngineClient } from '@/engine/engineClient'
import type { BoardArrow } from '@/ui/ChessboardView'

interface HintState {
  /** The exact point in the game the hint is for. */
  game: Game
  status: 'loading' | 'ready' | 'failed'
  arrow: BoardArrow | null
}

/**
 * Finds the best move on request. The search is cancelled as soon as the position changes, because
 * the opponent's reply waits in the same queue behind it.
 */
export function useHint(engine: EngineClient | null, gameId: string, game: Game) {
  const [state, setState] = useState<HintState | null>(null)
  const controller = useRef<AbortController | null>(null)

  useEffect(
    () => () => {
      controller.current?.abort()
      controller.current = null
    },
    [engine, game],
  )

  const ask = () => {
    if (!engine) return
    controller.current?.abort()
    const current = new AbortController()
    controller.current = current
    setState({ game, status: 'loading', arrow: null })
    engine
      .search(
        {
          gameId,
          startFen: game.startFen,
          moves: game.moves.slice(0, game.ply).map(({ uci }) => uci),
          depth: 14,
          moveTime: 3000,
        },
        { signal: current.signal },
      )
      .then(({ bestMove }) => {
        const arrow = !bestMove ? null : { from: bestMove.slice(0, 2), to: bestMove.slice(2, 4) }
        setState({ game, status: arrow ? 'ready' : 'failed', arrow })
      })
      .catch((error: unknown) => {
        if (!isAbort(error)) setState({ game, status: 'failed', arrow: null })
      })
  }

  const current = state?.game === game ? state : null
  return {
    ask,
    arrow: current?.arrow ?? null,
    loading: current?.status === 'loading',
    failed: current?.status === 'failed',
  }
}
