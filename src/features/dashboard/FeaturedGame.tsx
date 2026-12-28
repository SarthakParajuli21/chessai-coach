import { Chess } from 'chess.js'
import { ChevronRight, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { operaGame } from '@/content/featuredGame'
import { Board } from '@/ui/Board'
import { Button } from '@/ui/Button'

function buildPositions() {
  const chess = new Chess(operaGame.fen)
  return [
    { fen: operaGame.fen as string, marked: [] as string[], san: '', note: operaGame.prompt },
    ...operaGame.moves.map(({ san, note }) => {
      const { from, to } = chess.move(san)
      return { fen: chess.fen(), marked: [from, to] as string[], san, note }
    }),
  ]
}

export function FeaturedGame() {
  const [positions] = useState(buildPositions)
  const [step, setStep] = useState(0)
  const position = positions[step]
  if (!position) return null
  const finished = step === positions.length - 1

  return (
    <section
      aria-label="Featured position"
      className="rounded-xl border border-line bg-surface p-4 sm:p-5 md:max-lg:grid md:max-lg:grid-cols-2 md:max-lg:gap-6"
    >
      <Board
        fen={position.fen}
        marked={position.marked}
        label={`${operaGame.title}. ${position.san} ${position.note}`}
      />
      <div className="mt-5 md:max-lg:mt-0">
        {/* Fixed height keeps the page still while stepping through the moves. */}
        <div className="min-h-24">
          <h2 className="text-lg font-semibold tracking-tight">{operaGame.title}</h2>
          <p aria-live="polite" className="mt-1 text-sm leading-relaxed text-muted">
            {position.san && <strong className="text-ink">{position.san} </strong>}
            {position.note}
          </p>
        </div>
        <Button
          variant="secondary"
          className="mt-3 w-full"
          onClick={() => {
            setStep(finished ? 0 : step + 1)
          }}
        >
          {finished ? 'Replay' : 'Next move'}
          {finished ? <RotateCcw aria-hidden size={16} /> : <ChevronRight aria-hidden size={16} />}
        </Button>
      </div>
    </section>
  )
}
