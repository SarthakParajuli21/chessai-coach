import type { Color } from 'chess.js'
import { fenAt, statusOf, type Game } from './game'

/** How long a drawn position has to be held. */
export const HOLD_MOVES = 20

export type EndgameOutcome = { over: false } | { over: true; success: boolean }

/** Judges an endgame exercise from the moves played. */
export function endgameOutcome(game: Game, goal: 'win' | 'draw', side: Color): EndgameOutcome {
  const status = statusOf(game)
  if (status.over) {
    return { over: true, success: goal === 'win' ? status.winner === side : status.winner === null }
  }
  if (goal === 'win') return { over: false }
  const played = game.moves.slice(0, game.ply).filter(({ color }) => color === side).length
  // With a new queen on the board the draw is gone, even if checkmate is still some way off.
  const enemyQueen = side === 'w' ? 'q' : 'Q'
  const placement = fenAt(game).split(' ')[0] ?? ''
  if (played >= HOLD_MOVES && !placement.includes(enemyQueen)) return { over: true, success: true }
  return { over: false }
}
