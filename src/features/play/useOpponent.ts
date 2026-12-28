import { Chess } from 'chess.js'
import { useEffect, useState } from 'react'
import { fenAt, playMove, type Game } from '@/domain/game'
import { isAbort, type EngineClient } from '@/engine/engineClient'
import type { Level } from '@/engine/levels'

const MIN_THINKING_TIME = 400

/** Plays the engine's reply whenever `thinking` is true. */
export function useOpponent(
  engine: EngineClient | null,
  thinking: boolean,
  gameId: string,
  game: Game,
  level: Level | undefined,
  onMove: (game: Game) => void,
) {
  const [failure, setFailure] = useState<{ game: Game; message: string } | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!engine || !thinking || !level) return
    const controller = new AbortController()
    const pause = new Promise((resolve) => setTimeout(resolve, MIN_THINKING_TIME))

    const reply = async () => {
      const random = Math.random() < level.randomMoves
      const uci = random
        ? randomMove(fenAt(game))
        : (
            await engine.search(
              {
                ...level.search,
                gameId,
                startFen: game.startFen,
                moves: game.moves.map(({ uci }) => uci),
              },
              { signal: controller.signal },
            )
          ).bestMove
      await pause
      if (controller.signal.aborted) return
      const next = uci && playMove(game, uci)
      if (!next) throw new Error('The engine didn’t return a move.')
      onMove(next)
    }
    reply().catch((error: unknown) => {
      if (isAbort(error) || controller.signal.aborted) return
      setFailure({ game, message: error instanceof Error ? error.message : 'The engine failed.' })
    })
    return () => {
      controller.abort()
    }
  }, [engine, thinking, gameId, game, level, onMove, attempt])

  return {
    error: thinking && failure?.game === game ? failure.message : null,
    retry: () => {
      setFailure(null)
      setAttempt((count) => count + 1)
    },
  }
}

function randomMove(fen: string) {
  const moves = new Chess(fen).moves({ verbose: true })
  return moves[Math.floor(Math.random() * moves.length)]?.lan ?? null
}
