import { finalScore } from '@/domain/evaluation'
import { goTo, statusOf, type Game } from '@/domain/game'
import type { PositionEval } from '@/domain/review'
import type { EngineClient } from './engineClient'

interface Options {
  gameId: string
  depth: number
  signal: AbortSignal
  onProgress: (done: number, total: number) => void
}

/** Evaluates every position of a game, in order. */
export async function analyzeGame(
  engine: Pick<EngineClient, 'search'>,
  game: Game,
  { gameId, depth, signal, onProgress }: Options,
): Promise<PositionEval[]> {
  const total = game.moves.length + 1
  const evals: PositionEval[] = []
  for (let ply = 0; ply < total; ply++) {
    onProgress(ply, total)
    const status = statusOf(goTo(game, ply))
    // A repeated position or the fifty-move rule only ends the game if the players stopped there.
    const claimable =
      status.over && (status.reason === 'repetition' || status.reason === 'fifty-moves')
    const settled = claimable && ply < total - 1 ? null : finalScore(status)
    if (settled) {
      evals.push({ score: settled, lines: [] })
      continue
    }
    const { lines } = await engine.search(
      {
        gameId,
        startFen: game.startFen,
        moves: game.moves.slice(0, ply).map((move) => move.uci),
        depth,
        // The second line shows whether the best move was the only good one.
        lines: 2,
      },
      { signal },
    )
    const best = lines[0]
    if (!best) throw new Error('The engine gave no evaluation for a position.')
    evals.push({ score: best.score, lines })
  }
  onProgress(total, total)
  return evals
}
