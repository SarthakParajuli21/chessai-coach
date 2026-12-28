import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db, type SavedGame, type SavedReview } from '@/data/db'
import { buildPuzzles } from '@/data/training'
import { isAbort, type EngineClient } from '@/engine/engineClient'
import { ButtonLink } from '@/ui/Button'
import { Panel } from '@/ui/Panel'

/** Turns the tactics missed in this game into puzzles, once, and says how many there are. */
export function GamePuzzles({
  engine,
  saved,
  review,
}: {
  engine: EngineClient | null
  saved: SavedGame
  review: SavedReview
}) {
  const [failed, setFailed] = useState(false)
  const built = review.puzzlesBuilt === true
  const count = useLiveQuery(
    () => db.puzzles.where('gameId').equals(saved.id).count(),
    [saved.id],
    0,
  )

  useEffect(() => {
    if (!engine || built) return
    const controller = new AbortController()
    buildPuzzles(engine, saved, review, controller.signal).catch((error: unknown) => {
      if (!isAbort(error)) setFailed(true)
    })
    return () => {
      controller.abort()
    }
  }, [engine, built, saved, review])

  return (
    <Panel title="Puzzles from this game">
      <p aria-live="polite" className="mt-2 text-sm leading-relaxed text-muted">
        {failed
          ? 'The engine stopped while looking for puzzles. Reload the page to try again.'
          : !built
            ? 'Looking for tactics you can practice…'
            : count > 0
              ? `${count === 1 ? 'One position' : `${String(count)} positions`} from this game had a tactic you missed or allowed. Try to find ${count === 1 ? 'it' : 'them'}.`
              : 'No position had a missed tactic with one clear answer, so there is nothing to turn into a puzzle.'}
      </p>
      {built && count > 0 && (
        <ButtonLink to="/training/tactics?theme=games" variant="secondary" className="mt-4">
          {count === 1 ? 'Practice it' : 'Practice them'}
        </ButtonLink>
      )}
    </Panel>
  )
}
