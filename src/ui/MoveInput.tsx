import { useState } from 'react'
import { Button } from './Button'

/** Plays a typed move. Returns false from onSubmit to show that the move isn't legal. */
export function MoveInput({ onSubmit }: { onSubmit: (san: string) => boolean }) {
  const [value, setValue] = useState('')
  const [invalid, setInvalid] = useState(false)
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        const move = value.trim()
        if (!move) return
        if (onSubmit(move)) setValue('')
        else setInvalid(true)
      }}
    >
      <div className="flex gap-2">
        <input
          aria-label="Type a move"
          aria-invalid={invalid}
          aria-describedby="move-input-error"
          placeholder="Type a move, like Nf3"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          value={value}
          onChange={(event) => {
            setValue(event.target.value)
            setInvalid(false)
          }}
          className={fieldClass}
        />
        <Button type="submit" variant="secondary">
          Play
        </Button>
      </div>
      <p id="move-input-error" role="alert" className="text-sm text-blunder">
        {invalid && <span className="mt-2 block">That isn’t a legal move here.</span>}
      </p>
    </form>
  )
}

const fieldClass =
  'min-h-11 w-full min-w-0 rounded-lg border border-line bg-surface px-3 text-sm placeholder:text-muted'
