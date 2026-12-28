import type { Color } from 'chess.js'
import type { PositionStatus } from './game'
import { colorName, opposite } from './position'

/** The outcome in words, or null while the game is still going. */
export function describeEnding(status: PositionStatus, resigned: Color | null): string | null {
  if (resigned) return `${colorName(resigned)} resigned. ${colorName(opposite(resigned))} wins.`
  if (!status.over) return null
  switch (status.reason) {
    case 'checkmate':
      return `Checkmate. ${status.winner ? colorName(status.winner) : ''} wins.`
    case 'stalemate':
      return 'Stalemate. The game is a draw.'
    case 'repetition':
      return 'Draw. The same position came up three times.'
    case 'fifty-moves':
      return 'Draw. Fifty moves passed without a capture or pawn move.'
    case 'insufficient-material':
      return 'Draw. Neither side has enough pieces left to checkmate.'
  }
}
