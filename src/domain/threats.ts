import { Chess, type Color, type Square } from 'chess.js'
import { opposite, pieceNames, pieceValues } from './position'

export interface Forcing {
  checks: string[]
  /** Captures that aren't checks, biggest prize first. */
  captures: string[]
  /** Pieces of the side to move that are attacked while undefended, or by something cheaper. */
  inDanger: string[]
}

/** What to look at first in any position. Plain facts about the board, with no judgement. */
export function forcingMoves(fen: string): Forcing {
  const chess = new Chess(fen)
  const side = chess.turn()
  const enemy = opposite(side)
  const moves = chess.moves({ verbose: true })
  const isCheck = (san: string) => /[+#]$/.test(san)
  const inDanger = chess
    .board()
    .flat()
    .flatMap((piece) => {
      if (piece?.color !== side || piece.type === 'k') return []
      const attackers = chess.attackers(piece.square, enemy)
      if (attackers.length === 0) return []
      const value = (square: Square) => pieceValues[chess.get(square)?.type ?? 'p']
      const undefended = chess.attackers(piece.square, side).length === 0
      const cheaper = attackers.some(
        (square) => chess.get(square)?.type !== 'k' && value(square) < pieceValues[piece.type],
      )
      return undefended || cheaper ? [`${pieceNames[piece.type]} on ${piece.square}`] : []
    })
  return {
    checks: moves.filter(({ san }) => isCheck(san)).map(({ san }) => san),
    captures: moves
      .filter((move) => (move.isCapture() || move.isEnPassant()) && !isCheck(move.san))
      .sort((a, b) => pieceValues[b.captured ?? 'p'] - pieceValues[a.captured ?? 'p'])
      .map(({ san }) => san),
    inDanger,
  }
}

export interface PawnFeatures {
  /** Files with two or more pawns of the side. */
  doubled: string[]
  /** Squares of pawns with no pawn of their side on a neighboring file. */
  isolated: string[]
  /** Squares of pawns that no enemy pawn can block or capture on the way. */
  passed: string[]
}

/** Lasting features of a side's pawns, which can be read straight off the board. */
export function pawnFeatures(fen: string, side: Color): PawnFeatures {
  const pawns = new Chess(fen)
    .board()
    .flat()
    .flatMap((piece) =>
      piece?.type === 'p'
        ? [
            {
              color: piece.color,
              square: piece.square,
              file: piece.square.charCodeAt(0),
              rank: Number(piece.square[1]),
            },
          ]
        : [],
    )
  const own = pawns.filter(({ color }) => color === side)
  const enemy = pawns.filter(({ color }) => color !== side)
  const files = [...new Set(own.map(({ file }) => file))].sort((a, b) => a - b)
  return {
    doubled: files
      .filter((file) => own.filter((pawn) => pawn.file === file).length > 1)
      .map((file) => String.fromCharCode(file)),
    isolated: own
      .filter(({ file }) => !own.some((other) => Math.abs(other.file - file) === 1))
      .map(({ square }) => square),
    passed: own
      .filter(
        ({ file, rank }) =>
          !enemy.some(
            (other) =>
              Math.abs(other.file - file) <= 1 &&
              (side === 'w' ? other.rank > rank : other.rank < rank),
          ),
      )
      .map(({ square }) => square),
  }
}
