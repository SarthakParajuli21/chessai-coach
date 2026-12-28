import { BookOpen, ChevronRight, Crown, Target } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { lazy, Suspense } from 'react'
import { Link } from 'react-router'
import { loadProgress, type Progress } from '@/data/progress'
import { WeaknessList } from '@/features/review/WeaknessList'
import { ButtonLink } from '@/ui/Button'
import { Page } from '@/ui/Page'
import { Panel } from '@/ui/Panel'
import { FairPlayNotice } from './FairPlayNotice'

// Loaded separately so other pages don't download the board.
const FeaturedGame = lazy(() =>
  import('./FeaturedGame').then((module) => ({ default: module.FeaturedGame })),
)

const measures: { label: string; hint: string; value: (progress: Progress) => string | null }[] = [
  {
    label: 'Games reviewed',
    hint: 'Games where you’ve said which side you played',
    value: ({ gamesReviewed }) => (gamesReviewed ? String(gamesReviewed) : null),
  },
  {
    label: 'Accuracy',
    hint: 'Average over reviewed games',
    value: ({ accuracy }) => (accuracy === null ? null : `${accuracy.toFixed(1)}%`),
  },
  {
    label: 'Blunders per game',
    hint: 'Moves that cost 15 points or more of winning chances',
    value: ({ blundersPerGame }) => (blundersPerGame === null ? null : blundersPerGame.toFixed(1)),
  },
  {
    label: 'Puzzles solved',
    hint: 'First try, without hints',
    value: ({ puzzlesSolved }) => (puzzlesSolved ? String(puzzlesSolved) : null),
  },
]

const training = [
  {
    to: '/training/tactics',
    title: 'Tactics',
    text: 'Forks, pins and mates, including the ones you missed.',
    icon: Target,
  },
  {
    to: '/training/openings',
    title: 'Openings',
    text: 'Learn main lines and rehearse them until they stick.',
    icon: BookOpen,
  },
  {
    to: '/training/endgames',
    title: 'Endgames',
    text: 'Convert the wins and hold the draws.',
    icon: Crown,
  },
]

export function DashboardPage() {
  const progress = useLiveQuery(() => loadProgress().catch(() => null))

  return (
    <Page title="Dashboard">
      <FairPlayNotice />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_25rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <section className="rounded-xl bg-accent-soft p-6 sm:p-8">
            <h2 className="max-w-md text-2xl font-semibold tracking-tight">
              {progress?.gamesReviewed
                ? 'Ready for your next game?'
                : 'Your coaching starts with one game'}
            </h2>
            <p className="mt-3 max-w-lg leading-relaxed text-muted">
              Play Stockfish or bring a game you’ve finished. The review shows where it turned, and
              what to practice next.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <ButtonLink to="/play">Play a game</ButtonLink>
              <ButtonLink to="/games" variant="secondary">
                Import a PGN
              </ButtonLink>
            </div>
          </section>

          <Panel title="Your progress">
            <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-6">
              {measures.map(({ label, hint, value }) => {
                const shown = progress ? value(progress) : null
                return (
                  <div key={label} className="border-t border-line pt-4">
                    <dt className="text-sm font-medium">{label}</dt>
                    <dd className="mt-1">
                      {shown ? (
                        <span className="text-2xl font-semibold">{shown}</span>
                      ) : (
                        <span className="text-2xl font-semibold text-muted">
                          <span aria-hidden>–</span>
                          <span className="sr-only">No data yet</span>
                        </span>
                      )}
                      <span className="mt-1 block text-sm text-muted">{hint}</span>
                    </dd>
                  </div>
                )
              })}
            </dl>
            <ButtonLink to="/progress" variant="secondary" className="mt-6">
              See all progress
            </ButtonLink>
          </Panel>
        </div>

        <Suspense
          fallback={
            <div aria-hidden className="min-h-[34rem] rounded-xl border border-line bg-surface" />
          }
        >
          <FeaturedGame />
        </Suspense>

        <Panel title="Training">
          <ul className="mt-3 divide-y divide-line">
            {training.map(({ to, title, text, icon: Icon }) => (
              <li key={title}>
                <Link to={to} className="group flex items-center gap-4 rounded-lg py-4">
                  <Icon aria-hidden size={22} className="shrink-0 text-accent" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium group-hover:text-accent">{title}</span>
                    <span className="mt-0.5 block text-sm text-muted">{text}</span>
                  </span>
                  <ChevronRight aria-hidden size={18} className="shrink-0 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Recurring mistakes">
          {progress && progress.weaknesses.length > 0 ? (
            <WeaknessList weaknesses={progress.weaknesses} limit={3} />
          ) : (
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Nothing to show yet. Once you’ve reviewed a few games, the mistakes you repeat will be
              listed here, most costly first.
            </p>
          )}
        </Panel>
      </div>
    </Page>
  )
}
