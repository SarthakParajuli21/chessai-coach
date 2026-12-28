import { Chess, type Color, type Square } from 'chess.js'
import { useMemo, useState, type CSSProperties, type KeyboardEvent } from 'react'
import type { MoveInput, Promotion } from '@/domain/game'
import { colorName, pieceNames } from '@/domain/position'
import {
  captureStyle,
  checkStyle,
  cursorStyle,
  markStyle,
  selectedStyle,
  targetStyle,
} from './boardStyles'
import { ChessboardView, PieceImage, type BoardArrow } from './ChessboardView'
import { Modal } from './Modal'

interface PlayableBoardProps {
  fen: string
  orientation: Color
  /** Which side's pieces the user may move. */
  movable: Color | 'both' | null
  onMove: (move: MoveInput) => void
  lastMove?: { from: string; to: string } | undefined
  arrows?: BoardArrow[]
  /** A square to point out, such as the piece to move. */
  highlight?: string | null
}

const promotions: Promotion[] = ['q', 'r', 'b', 'n']

export function PlayableBoard({
  fen,
  orientation,
  movable,
  onMove,
  lastMove,
  arrows,
  highlight,
}: PlayableBoardProps) {
  const chess = useMemo(() => new Chess(fen), [fen])
  const canMove = movable === 'both' || movable === chess.turn()
  const legal = useMemo(() => (canMove ? chess.moves({ verbose: true }) : []), [chess, canMove])

  // Tied to a position, so a selection can't outlive the position it was made in.
  const [selection, setSelection] = useState<{ fen: string; square: string } | null>(null)
  const [promoting, setPromoting] = useState<{ fen: string; from: string; to: string } | null>(null)
  const [cursor, setCursor] = useState<string | null>(null)
  const selected = selection?.fen === fen ? selection.square : null
  const pending = promoting?.fen === fen ? promoting : null

  const isOwn = (square: string) => legal.some((move) => move.from === square)

  const attempt = (from: string, to: string): boolean => {
    const matches = legal.filter((move) => move.from === from && move.to === to)
    if (matches.length === 0) return false
    setSelection(null)
    if (matches[0]?.promotion) {
      setPromoting({ fen, from, to })
      return false
    }
    onMove({ from, to })
    return true
  }

  const choose = (square: string) => {
    if (selected && attempt(selected, square)) return
    if (selected && legal.some((move) => move.from === selected && move.to === square)) return
    setSelection(square !== selected && isOwn(square) ? { fen, square } : null)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const steps: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, 1],
      ArrowDown: [0, -1],
    }
    const step = steps[event.key]
    if (step) {
      event.preventDefault()
      event.stopPropagation()
      if (!cursor) {
        setCursor(orientation === 'w' ? 'e2' : 'e7')
        return
      }
      const direction = orientation === 'w' ? 1 : -1
      const file = Math.max(0, Math.min(7, cursor.charCodeAt(0) - 97 + step[0] * direction))
      const rank = Math.max(1, Math.min(8, Number(cursor.charAt(1)) + step[1] * direction))
      setCursor(`${String.fromCharCode(97 + file)}${String(rank)}`)
    } else if ((event.key === 'Enter' || event.key === ' ') && cursor) {
      event.preventDefault()
      choose(cursor)
    } else if (event.key === 'Escape') setSelection(null)
  }

  const describe = (square: string) => {
    const piece = chess.get(square as Square)
    const name = piece ? `${colorName(piece.color)} ${pieceNames[piece.type]}` : 'empty'
    const canGo = selected && legal.some((move) => move.from === selected && move.to === square)
    return `${square}, ${name}${square === selected ? ', selected' : ''}${canGo ? ', legal move' : ''}`
  }

  const squareStyles: Record<string, CSSProperties> = {}
  const add = (square: string, style: CSSProperties) => {
    squareStyles[square] = { ...squareStyles[square], ...style }
  }
  if (lastMove) {
    add(lastMove.from, markStyle)
    add(lastMove.to, markStyle)
  }
  if (highlight) add(highlight, selectedStyle)
  if (chess.isCheck()) {
    const king = chess.findPiece({ type: 'k', color: chess.turn() })[0]
    if (king) add(king, checkStyle)
  }
  if (selected) {
    add(selected, selectedStyle)
    for (const move of legal.filter(({ from }) => from === selected)) {
      add(move.to, move.isCapture() || move.isEnPassant() ? captureStyle : targetStyle)
    }
  }
  if (cursor) add(cursor, cursorStyle)

  return (
    <>
      <div
        role="application"
        aria-label={`Chessboard, ${colorName(chess.turn())} to move. Use the arrow keys to move around and Enter to pick up or place a piece.`}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onBlur={() => {
          setCursor(null)
        }}
      >
        <ChessboardView
          fen={fen}
          orientation={orientation}
          squareStyles={squareStyles}
          {...(arrows && { arrows })}
          canDrag={isOwn}
          onDrop={attempt}
          onSquareClick={choose}
        />
        <p aria-live="polite" className="sr-only">
          {cursor && describe(cursor)}
        </p>
      </div>
      {pending && (
        <Modal
          title="Promote pawn"
          onClose={() => {
            setPromoting(null)
          }}
        >
          <div className="mt-5 grid grid-cols-4 gap-3">
            {promotions.map((promotion) => (
              <button
                key={promotion}
                type="button"
                onClick={() => {
                  setPromoting(null)
                  onMove({ from: pending.from, to: pending.to, promotion })
                }}
                className="flex flex-col items-center gap-2 rounded-lg border border-line p-2 text-sm font-medium capitalize hover:bg-sunken"
              >
                <span className="aspect-square w-full max-w-20 rounded bg-(--board-light)">
                  <PieceImage color={chess.turn()} type={promotion} />
                </span>
                {pieceNames[promotion]}
              </button>
            ))}
          </div>
        </Modal>
      )}
    </>
  )
}
