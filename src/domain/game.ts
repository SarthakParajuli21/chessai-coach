import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'
import { opposite, START_FEN, turnOf } from './position'

export type Promotion = 'q' | 'r' | 'b' | 'n'

export interface MoveInput {
  from: string
  to: string
  promotion?: Promotion
}

export interface GameMove {
  san: string
  /** Move in the engine's notation, such as e2e4 or e7e8q. */
  uci: string
  from: Square
  to: Square
  color: Color
  piece: PieceSymbol
  captured?: PieceSymbol
  /** Position after the move. */
  fen: string
}

/** A line of play and the point being looked at. `ply` counts the moves already made. */
export interface Game {
  startFen: string
  moves: GameMove[]
  ply: number
}

type EndReason = 'checkmate' | 'stalemate' | 'repetition' | 'fifty-moves' | 'insufficient-material'

export type PositionStatus =
  | { over: false; check: boolean }
  | { over: true; reason: EndReason; winner: Color | null; check: boolean }

export const newGame = (startFen = START_FEN): Game => ({ startFen, moves: [], ply: 0 })

export const fenAt = (game: Game, ply = game.ply) => game.moves[ply - 1]?.fen ?? game.startFen

function toGameMove(move: Move): GameMove {
  return {
    san: move.san,
    uci: move.lan,
    from: move.from,
    to: move.to,
    color: move.color,
    piece: move.piece,
    ...(move.captured && { captured: move.captured }),
    fen: move.after,
  }
}

function append(game: Game, move: Move): Game {
  const moves = [...game.moves.slice(0, game.ply), toGameMove(move)]
  return { ...game, moves, ply: moves.length }
}

/** Plays a move from the current point, replacing any later moves. Returns null if it's illegal. */
export function playMove(game: Game, input: MoveInput | string): Game | null {
  const chess = new Chess(fenAt(game))
  try {
    return append(game, chess.move(input))
  } catch {
    return null
  }
}

export function gameFromSans(startFen: string, sans: string[], ply = sans.length): Game {
  const chess = new Chess(startFen)
  const moves = sans.map((san) => toGameMove(chess.move(san)))
  return { startFen, moves, ply: Math.max(0, Math.min(ply, moves.length)) }
}

export const goTo = (game: Game, ply: number): Game => ({
  ...game,
  ply: Math.max(0, Math.min(ply, game.moves.length)),
})

/** Judges the position with the moves that led to it, which repetition needs. */
export function statusOf(game: Game): PositionStatus {
  const chess = new Chess(game.startFen)
  for (const { san } of game.moves.slice(0, game.ply)) chess.move(san)
  const check = chess.isCheck()
  const ended = (reason: EndReason, winner: Color | null = null): PositionStatus => ({
    over: true,
    reason,
    winner,
    check,
  })
  if (chess.isCheckmate()) return ended('checkmate', opposite(chess.turn()))
  if (chess.isStalemate()) return ended('stalemate')
  if (chess.isInsufficientMaterial()) return ended('insufficient-material')
  if (chess.isThreefoldRepetition()) return ended('repetition')
  if (chess.isDrawByFiftyMoves()) return ended('fifty-moves')
  return { over: false, check }
}

/** "12." for White's moves and "12…" for Black's, counted from the starting position. */
export function moveLabel(startFen: string, ply: number) {
  const { number, color } = moveNumber(startFen, ply)
  return color === 'w' ? `${String(number)}.` : `${String(number)}…`
}

/** Move number and side for the move that takes the game from `ply` to `ply + 1`. */
export function moveNumber(startFen: string, ply: number): { number: number; color: Color } {
  const first = Number(startFen.split(' ')[5]) || 1
  const offset = turnOf(startFen) === 'b' ? 1 : 0
  return {
    number: first + Math.floor((ply + offset) / 2),
    color: (ply + offset) % 2 === 0 ? 'w' : 'b',
  }
}
