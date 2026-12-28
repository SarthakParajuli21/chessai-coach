import { useState } from 'react'
import { newGame, type Game } from '@/domain/game'
import { parsePgn } from '@/domain/pgn'
import { parseFen } from '@/domain/position'
import { Button } from '@/ui/Button'
import { Modal } from '@/ui/Modal'

/** Reads a FEN or a PGN, whichever was pasted. */
function readPosition(text: string): { game: Game } | { error: string } {
  const value = text.trim()
  if (!value) return { error: 'Paste a FEN or PGN first.' }
  if (/^[1-8pnbrqkPNBRQK]+(\/[1-8pnbrqkPNBRQK]+){7}(\s|$)/.test(value)) {
    const parsed = parseFen(value)
    return parsed.ok ? { game: newGame(parsed.fen) } : { error: parsed.error }
  }
  const { games, errors } = parsePgn(value)
  const first = games[0]
  if (first) return { game: first.game }
  return { error: errors[0]?.message ?? 'This isn’t a FEN or PGN.' }
}

export function LoadDialog({
  onLoad,
  onClose,
}: {
  onLoad: (game: Game) => void
  onClose: () => void
}) {
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  return (
    <Modal title="Load a position or game" onClose={onClose}>
      <form
        className="mt-4"
        onSubmit={(event) => {
          event.preventDefault()
          const result = readPosition(text)
          if ('error' in result) setError(result.error)
          else onLoad(result.game)
        }}
      >
        <label htmlFor="load-text" className="text-sm text-muted">
          Paste a FEN or a PGN. This replaces what’s on the board.
        </label>
        <textarea
          id="load-text"
          rows={7}
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            setError(null)
          }}
          className="mt-2 w-full rounded-lg border border-line bg-surface p-3 font-mono text-sm"
        />
        <p role="alert" className="mt-2 text-sm text-blunder empty:hidden">
          {error}
        </p>
        <Button type="submit" className="mt-3">
          Load
        </Button>
      </form>
    </Modal>
  )
}
