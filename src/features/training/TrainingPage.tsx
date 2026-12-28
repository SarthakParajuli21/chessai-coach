import { useLiveQuery } from 'dexie-react-hooks'
import { BookOpen, ChevronRight, Crown, Target } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { db } from '@/data/db'
import { buildPuzzles } from '@/data/training'
import { tacticsRating } from '@/domain/stats'
import { isAbort } from '@/engine/engineClient'
import { useEngine } from '@/engine/useEngine'
import { Button } from '@/ui/Button'
import { Page } from '@/ui/Page'
import { Panel } from '@/ui/Panel'
import { PlanPanel } from './PlanPanel'

const loadOverview = async () => {
  const [games, reviews, puzzles, attempts, cards] = await Promise.all([
    db.games.toArray(),
    db.reviews.toArray(),
    db.puzzles.toArray(),
    db.attempts.toArray(),
    db.cards.toArray(),
  ])
  const now = Date.now()
  const tried = new Set(
    attempts.filter(({ kind }) => kind === 'tactics').map(({ itemId }) => itemId),
  )
  const colors = new Map(games.map(({ id, playerColor }) => [id, playerColor]))
  const due = (kind: string) => cards.filter((card) => card.kind === kind && card.due <= now).length
  return {
    rating: tacticsRating(attempts),
    own: puzzles.filter(({ id }) => !tried.has(id)).length,
    due: { tactics: due('tactics'), opening: due('opening'), endgame: due('endgame') },
    unsearched: reviews.filter(({ puzzlesBuilt, gameId }) => !puzzlesBuilt && colors.get(gameId))
      .length,
  }
}

export function TrainingPage() {
  const overview = useLiveQuery(loadOverview)
  const dueText = (count: number | undefined) => (count ? `${String(count)} due again.` : '')
  const rating = overview?.rating
  const items = [
    {
      to: '/training/tactics',
      title: 'Tactics',
      icon: Target,
      text: [
        overview?.own
          ? `${String(overview.own)} new from your games.`
          : 'Forks, pins, skewers, discovered attacks and mates.',
        dueText(overview?.due.tactics),
        rating?.rating
          ? `Your rating: ${String(rating.rating)}.`
          : rating && `Solve ${String(rating.needed - rating.count)} rated puzzles for a rating.`,
      ],
    },
    {
      to: '/training/openings',
      title: 'Openings',
      icon: BookOpen,
      text: ['Learn main lines, then play them from memory.', dueText(overview?.due.opening)],
    },
    {
      to: '/training/endgames',
      title: 'Endgames',
      icon: Crown,
      text: ['Play key positions out against Stockfish.', dueText(overview?.due.endgame)],
    },
  ]
  return (
    <Page title="Training" intro="Practice chosen from the mistakes in your own games.">
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-6">
          <Panel title="Practice">
            <ul className="mt-2 divide-y divide-line">
              {items.map(({ to, title, icon: Icon, text }) => (
                <li key={to}>
                  <Link to={to} className="group flex items-center gap-4 rounded-lg py-4">
                    <Icon aria-hidden size={22} className="shrink-0 text-accent" />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium group-hover:text-accent">{title}</span>
                      <span className="mt-0.5 block text-sm leading-relaxed text-muted">
                        {text.filter(Boolean).join(' ')}
                      </span>
                    </span>
                    <ChevronRight aria-hidden size={18} className="shrink-0 text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
          {overview && overview.unsearched > 0 && <FindPuzzles count={overview.unsearched} />}
        </div>
        <PlanPanel />
      </div>
    </Page>
  )
}

/** Searches games that were reviewed before puzzles existed. */
function FindPuzzles({ count }: { count: number }) {
  const engine = useEngine()
  const [running, setRunning] = useState(false)
  const [failed, setFailed] = useState(false)
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])

  const run = async () => {
    if (!engine) return
    const abort = new AbortController()
    controller.current = abort
    setRunning(true)
    setFailed(false)
    try {
      const [games, reviews] = await Promise.all([db.games.toArray(), db.reviews.toArray()])
      for (const review of reviews) {
        const game = games.find(({ id }) => id === review.gameId)
        if (game?.playerColor && !review.puzzlesBuilt) {
          await buildPuzzles(engine, game, review, abort.signal)
        }
      }
    } catch (error) {
      if (!isAbort(error)) setFailed(true)
    }
    setRunning(false)
  }
  return (
    <Panel title="Find more puzzles">
      <p aria-live="polite" className="mt-2 text-sm leading-relaxed text-muted">
        {count === 1
          ? 'One reviewed game hasn’t been searched for puzzles.'
          : `${String(count)} reviewed games haven’t been searched for puzzles.`}
      </p>
      {failed && (
        <p role="alert" className="mt-2 text-sm text-blunder">
          The engine stopped. Try again.
        </p>
      )}
      <Button
        variant="secondary"
        className="mt-4"
        disabled={!engine || running}
        onClick={() => void run()}
      >
        {running ? 'Searching…' : 'Search my games'}
      </Button>
    </Panel>
  )
}
