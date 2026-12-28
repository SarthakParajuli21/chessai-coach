import type { Color } from 'chess.js'
import type { PositionStatus } from './game'

/** Always from White's side. Only the UCI parser deals with the engine's side-to-move scores. */
export type Score =
  | { kind: 'cp'; cp: number }
  /** `moves` is 0 when the game has already ended in checkmate. */
  | { kind: 'mate'; moves: number; winner: Color }

export interface EngineLine {
  score: Score
  depth: number
  /** Best play in UCI notation, starting with the candidate move. */
  pv: string[]
}

/**
 * White's chance of winning, 0–100. The curve is the one Lichess fitted to its games, so a pawn
 * counts for a lot in a level position and for little in a won one.
 */
export function winChance(score: Score): number {
  if (score.kind === 'mate') return score.winner === 'w' ? 100 : 0
  const cp = Math.max(-1000, Math.min(1000, score.cp))
  return 100 / (1 + Math.exp(-0.00368208 * cp))
}

export const winChanceFor = (score: Score, color: Color) =>
  color === 'w' ? winChance(score) : 100 - winChance(score)

export function formatScore(score: Score): string {
  if (score.kind === 'mate') {
    if (score.moves === 0) return score.winner === 'w' ? '1-0' : '0-1'
    return `${score.winner === 'b' ? '-' : ''}M${String(score.moves)}`
  }
  const pawns = (score.cp / 100).toFixed(2)
  if (Number(pawns) === 0) return '0.00'
  return score.cp > 0 ? `+${pawns}` : pawns
}

/** The score as a sentence, for people who don't read engine notation. */
export function describeScore(score: Score): string {
  if (score.kind === 'mate') {
    const side = score.winner === 'w' ? 'White' : 'Black'
    return score.moves === 0
      ? `${side} won by checkmate`
      : `${side} can force checkmate in ${String(score.moves)}`
  }
  const size = Math.abs(score.cp)
  if (size < 50) return 'The position is about equal'
  const side = score.cp > 0 ? 'White' : 'Black'
  if (size < 150) return `${side} is slightly better`
  if (size < 400) return `${side} is clearly better`
  return `${side} is winning`
}

/** The exact score of a finished position, which the engine isn't asked about. */
export function finalScore(status: PositionStatus): Score | null {
  if (!status.over) return null
  return status.winner ? { kind: 'mate', moves: 0, winner: status.winner } : { kind: 'cp', cp: 0 }
}
