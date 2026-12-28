import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

export const pieceNames: Record<PieceSymbol, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
}

/** Conventional values in pawns. The king has no trade value. */
export const pieceValues: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

export const colorName = (color: Color) => (color === 'w' ? 'White' : 'Black')
export const opposite = (color: Color): Color => (color === 'w' ? 'b' : 'w')
export const turnOf = (fen: string): Color => (fen.split(' ')[1] === 'b' ? 'b' : 'w')

export type FenResult = { ok: true; fen: string } | { ok: false; error: string }

/**
 * Checks a FEN more strictly than chess.js does. Stockfish aborts on positions that can't occur,
 * such as one where the side that just moved is in check, so those must never reach it.
 */
export function parseFen(input: string): FenResult {
  const parts = input.trim().split(/\s+/)
  // Many sites copy only the first four fields.
  if (parts.length === 4) parts.push('0', '1')

  let chess: Chess
  try {
    chess = new Chess(parts.join(' '))
  } catch (error) {
    const reason = error instanceof Error ? error.message.replace(/^Invalid FEN:\s*/, '') : ''
    return { ok: false, error: `This isn’t a valid FEN${reason ? `: ${reason}` : ''}.` }
  }

  for (const color of ['w', 'b'] as const) {
    const pieces = chess
      .board()
      .flat()
      .filter((piece) => piece?.color === color)
    const pawns = pieces.filter((piece) => piece?.type === 'p')
    if (pieces.length > 16 || pawns.length > 8) {
      return { ok: false, error: `${colorName(color)} has too many pieces in this position.` }
    }
  }

  const waiting = opposite(chess.turn())
  const king = chess.findPiece({ type: 'k', color: waiting })[0]
  if (!king || chess.isAttacked(king, chess.turn())) {
    return {
      ok: false,
      error: `This position can’t happen: ${colorName(waiting)} is in check but it’s ${colorName(chess.turn())}’s move.`,
    }
  }

  removeImpossibleCastling(chess)
  return { ok: true, fen: chess.fen() }
}

function removeImpossibleCastling(chess: Chess) {
  for (const color of ['w', 'b'] as const) {
    const rank = color === 'w' ? '1' : '8'
    const has = (file: string, type: PieceSymbol) => {
      const piece = chess.get(`${file}${rank}` as Square)
      return piece?.type === type && piece.color === color
    }
    const rights = chess.getCastlingRights(color)
    chess.setCastlingRights(color, {
      k: rights.k && has('e', 'k') && has('h', 'r'),
      q: rights.q && has('e', 'k') && has('a', 'r'),
    })
  }
}

/** Material on the board in pawns, positive when White has more. */
export function materialBalance(chess: Chess): number {
  let total = 0
  for (const piece of chess.board().flat()) {
    if (piece) total += pieceValues[piece.type] * (piece.color === 'w' ? 1 : -1)
  }
  return total
}
