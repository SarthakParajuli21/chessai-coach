import { useEffect, useRef, type CSSProperties } from 'react'
import { Chessboard, defaultPieces } from 'react-chessboard'

export interface BoardArrow {
  from: string
  to: string
}

interface ChessboardViewProps {
  fen: string
  orientation?: 'w' | 'b'
  squareStyles?: Record<string, CSSProperties>
  arrows?: BoardArrow[]
  canDrag?: (square: string) => boolean
  /** Return true if the move was made. Otherwise the piece goes back. */
  onDrop?: (from: string, to: string) => boolean
  onSquareClick?: (square: string) => void
}

/**
 * Draws the board. This is the only module that imports the board library, so it can be replaced
 * in one place. Pieces are kept out of the tab order; PlayableBoard adds its own keyboard control.
 */
export function ChessboardView({
  fen,
  orientation = 'w',
  squareStyles = {},
  arrows = [],
  canDrag,
  onDrop,
  onSquareClick,
}: ChessboardViewProps) {
  const root = useRef<HTMLDivElement>(null)

  // The library makes every piece an unnamed, focusable button and has no option to turn that off.
  useEffect(() => {
    const element = root.current
    if (!element) return
    const removeTabStops = () => {
      for (const piece of element.querySelectorAll('[role="button"]')) {
        for (const name of ['role', 'tabindex', 'aria-disabled', 'aria-roledescription']) {
          piece.removeAttribute(name)
        }
      }
    }
    removeTabStops()
    const observer = new MutationObserver(removeTabStops)
    observer.observe(element, { childList: true, subtree: true })
    return () => {
      observer.disconnect()
    }
  }, [])

  return (
    <div ref={root} aria-hidden className="overflow-hidden rounded-md">
      <Chessboard
        options={{
          position: fen,
          boardOrientation: orientation === 'w' ? 'white' : 'black',
          allowDragging: Boolean(onDrop),
          allowDrawingArrows: false,
          animationDurationInMs: 180,
          canDragPiece: ({ square }) => Boolean(square && canDrag?.(square)),
          onPieceDrop: ({ sourceSquare, targetSquare }) =>
            targetSquare ? (onDrop?.(sourceSquare, targetSquare) ?? false) : false,
          onSquareClick: ({ square }) => onSquareClick?.(square),
          darkSquareStyle: { backgroundColor: 'var(--board-dark)' },
          lightSquareStyle: { backgroundColor: 'var(--board-light)' },
          darkSquareNotationStyle: { color: '#14241a' },
          lightSquareNotationStyle: { color: '#3c5a44' },
          squareStyles,
          arrows: arrows.map(({ from, to }) => ({
            startSquare: from,
            endSquare: to,
            color: '#1f5fa8',
          })),
        }}
      />
    </div>
  )
}

export function PieceImage({ color, type }: { color: 'w' | 'b'; type: string }) {
  const render = defaultPieces[`${color}${type.toUpperCase()}`]
  return (
    <span aria-hidden className="block size-full">
      {render?.()}
    </span>
  )
}
