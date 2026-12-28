import type { Color } from 'chess.js'
import { useState } from 'react'
import type { PlaySetup } from '@/data/sessions'
import { parseFen, START_FEN } from '@/domain/position'
import { levels } from '@/engine/levels'
import { Button } from '@/ui/Button'
import { Choice } from '@/ui/Choice'

interface SetupFormProps {
  initial: PlaySetup | null
  onStart: (setup: PlaySetup, startFen: string) => void
}

export function SetupForm({ initial, onStart }: SetupFormProps) {
  const [opponent, setOpponent] = useState<PlaySetup['opponent']>(initial?.opponent ?? 'engine')
  const [levelId, setLevelId] = useState(initial?.levelId ?? 'casual')
  const [side, setSide] = useState<Color | 'random'>(initial?.playerColor ?? 'w')
  const [fen, setFen] = useState('')
  const [error, setError] = useState<string | null>(null)

  return (
    <form
      className="mt-5 flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        const position = fen.trim() ? parseFen(fen) : { ok: true as const, fen: START_FEN }
        if (!position.ok) {
          setError(position.error)
          return
        }
        const random = Math.random() < 0.5 ? 'w' : 'b'
        onStart({ opponent, levelId, playerColor: side === 'random' ? random : side }, position.fen)
      }}
    >
      <Choice
        legend="Opponent"
        name="opponent"
        value={opponent}
        onChange={setOpponent}
        columns={2}
        options={[
          { value: 'engine', label: 'Stockfish' },
          { value: 'human', label: 'Two players' },
        ]}
      />
      {opponent === 'engine' && (
        <>
          <Choice
            legend="Strength"
            name="level"
            value={levelId}
            onChange={setLevelId}
            columns={1}
            options={levels.map(({ id, name, description }) => ({
              value: id,
              label: name,
              description,
            }))}
          />
          <Choice
            legend="You play"
            name="side"
            value={side}
            onChange={setSide}
            options={[
              { value: 'w', label: 'White' },
              { value: 'b', label: 'Black' },
              { value: 'random', label: 'Random' },
            ]}
          />
        </>
      )}
      <div>
        <label htmlFor="start-fen" className="text-sm font-medium">
          Starting position (optional)
        </label>
        <input
          id="start-fen"
          value={fen}
          placeholder="Paste a FEN"
          aria-describedby="start-fen-error"
          onChange={(event) => {
            setFen(event.target.value)
            setError(null)
          }}
          className="mt-2 min-h-11 w-full rounded-lg border border-line bg-surface px-3 text-sm placeholder:text-muted"
        />
        <p id="start-fen-error" role="alert" className="mt-2 text-sm text-blunder empty:hidden">
          {error}
        </p>
      </div>
      <Button type="submit">Start game</Button>
    </form>
  )
}
