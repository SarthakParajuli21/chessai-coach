import { ChessboardView } from './ChessboardView'
import { markStyle } from './boardStyles'

interface BoardProps {
  /** Position in FEN. */
  fen: string
  /** Text alternative describing the position. */
  label: string
  /** Squares to mark, such as the last move. */
  marked?: string[]
}

/** A board to look at. Use PlayableBoard for one that takes moves. */
export function Board({ fen, label, marked = [] }: BoardProps) {
  return (
    <div role="img" aria-label={label}>
      <ChessboardView
        fen={fen}
        squareStyles={Object.fromEntries(marked.map((square) => [square, markStyle]))}
      />
    </div>
  )
}
