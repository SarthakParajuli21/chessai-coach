import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { endgames } from '@/content/endgames'
import { db } from '@/data/db'
import { ownReviews } from '@/data/progress'
import { loadOpeningNames, loadRepertoire } from '@/data/training'
import { motifInfo } from '@/domain/motifs'
import { lineId, scoreOf, type OpeningNames, type Repertoire } from '@/domain/openings'
import { colorName } from '@/domain/position'
import { findWeaknesses } from '@/domain/review'
import {
  average,
  endingRecords,
  gamePoints,
  gameResults,
  motifRecords,
  openingRecords,
  phaseLosses,
  playingRating,
  ratingHistory,
  recentActivity,
  recentChange,
  tacticsRating,
  trainingWeeks,
  type Activity,
  type EndingType,
  type GamePoint,
  type MotifRecord,
  type OpeningRecord,
  type RatingEstimate,
} from '@/domain/stats'
import { PlanPanel } from '@/features/training/PlanPanel'
import { WeaknessList } from '@/features/review/WeaknessList'
import { ButtonLink } from '@/ui/Button'
import { cx } from '@/ui/cx'
import { Page } from '@/ui/Page'
import { Panel } from '@/ui/Panel'
import {
  AccuracyChart,
  formatDay,
  MistakeChart,
  RatingChart,
  TrainingChart,
  trainingSeries,
} from './charts'

/** More than this and the marks run together. */
const MAX_GAMES = 40

async function loadData({ names, repertoire }: { names: OpeningNames; repertoire: Repertoire[] }) {
  const [games, reviews, attempts] = await Promise.all([
    db.games.toArray(),
    db.reviews.toArray(),
    db.attempts.toArray(),
  ])
  const own = ownReviews(games, reviews, names)
  const rated = games
    .filter((game) => game.ratedAgainst && game.playerColor && game.result !== '*')
    .sort((a, b) => a.createdAt - b.createdAt)
    .map(({ ratedAgainst, playerColor, result }) => ({
      opponentRating: ratedAgainst ?? 0,
      score: scoreOf(result, playerColor ?? 'w') ?? 0,
    }))
  const done = (kind: string) =>
    new Set(attempts.filter((a) => a.kind === kind && a.clean).map(({ itemId }) => itemId))
  const known = { opening: done('opening'), endgame: done('endgame') }
  const openingIds = repertoire.flatMap((opening) =>
    opening.lines.map((_, index) => lineId(opening, index)),
  )
  const tactics = attempts.filter(({ kind }) => kind === 'tactics')
  return {
    results: gameResults(games),
    endings: endingRecords(own),
    history: ratingHistory(attempts),
    activity: recentActivity(
      games.map(({ createdAt }) => createdAt),
      reviews.map(({ createdAt }) => createdAt),
      attempts,
    ),
    completion: [
      {
        name: 'Opening lines known',
        done: openingIds.filter((id) => known.opening.has(id)).length,
        total: openingIds.length,
      },
      {
        name: 'Endgames known',
        done: endgames.filter(({ id }) => known.endgame.has(id)).length,
        total: endgames.length,
      },
      {
        name: 'Puzzles solved first time',
        done: new Set(tactics.filter(({ clean }) => clean).map(({ itemId }) => itemId)).size,
        total: new Set(tactics.map(({ itemId }) => itemId)).size,
      },
    ],
    points: gamePoints(own),
    openings: openingRecords(own),
    motifs: motifRecords(own, attempts),
    phases: phaseLosses(own),
    weaknesses: findWeaknesses(own),
    weeks: trainingWeeks(attempts, Date.now()),
    attempts: attempts.length,
    tactics: tacticsRating(attempts),
    playing: playingRating(rated),
  }
}

export function ProgressPage() {
  const [content, setContent] = useState<Parameters<typeof loadData>[0] | null>(null)
  useEffect(() => {
    void Promise.all([loadOpeningNames(), loadRepertoire()]).then(([names, repertoire]) => {
      setContent({ names, repertoire })
    })
  }, [])
  const data = useLiveQuery(
    () => (content ? loadData(content).catch(() => null) : undefined),
    [content],
  )

  if (data === undefined) return <Page title="Progress">{<div className="min-h-dvh" />}</Page>
  if (data === null) {
    return (
      <Page title="Progress">
        <p role="alert">Your data couldn’t be read. Your browser may be blocking storage.</p>
      </Page>
    )
  }
  const { points, openings, motifs, phases, weaknesses, weeks, attempts, tactics, playing } = data
  const { results, endings, history, activity, completion } = data

  return (
    <Page
      title="Progress"
      intro="Everything here is counted from your own games and training. Estimates are marked as such."
    >
      <div className="flex flex-col gap-6">
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <PlanPanel />
          <Panel title="Rating estimates">
            <dl className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-1">
              <Rating
                name="Tactics"
                estimate={tactics}
                unit="rated puzzles"
                basis="From your results against puzzles rated by Lichess players. Tactics ratings usually run higher than playing ratings."
              />
              <Rating
                name="Playing"
                estimate={playing}
                unit="full games against the Club, Strong or Master level, without hints or take-backs"
                basis="From your last 20 or fewer such games, on Stockfish’s own scale. A club or online rating may differ by hundreds of points."
              />
            </dl>
          </Panel>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Panel title="Results">
            {results.games === 0 ? (
              <Note>
                Games you play against Stockfish, or import and say which side you played, are
                counted here.
              </Note>
            ) : (
              <>
                <dl className="mt-4 grid grid-cols-4 gap-4">
                  {(
                    [
                      ['Played', results.games],
                      ['Won', results.wins],
                      ['Drawn', results.draws],
                      ['Lost', results.losses],
                    ] as const
                  ).map(([name, value]) => (
                    <div key={name} className="border-t border-line pt-3">
                      <dt className="text-sm text-muted">{name}</dt>
                      <dd className="mt-1 text-2xl font-semibold">{value}</dd>
                    </div>
                  ))}
                </dl>
                <Note>
                  All saved games in which you said which side you played, including those with
                  hints.
                  {results.games > results.wins + results.draws + results.losses &&
                    ' Unfinished games have no result.'}
                </Note>
              </>
            )}
          </Panel>
          <Panel title="Recent activity">
            {activity.length === 0 ? (
              <Note>Nothing yet. Games, reviews and exercises are listed here by day.</Note>
            ) : (
              <ul className="mt-2 divide-y divide-line text-sm">
                {activity.map(({ day, ...counts }) => (
                  <li key={day} className="flex gap-4 py-2.5">
                    <span className="w-16 shrink-0 font-medium">{formatDay(day)}</span>
                    <span className="text-muted">{describeActivity(counts)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        {points.length === 0 ? (
          <Panel title="Your games">
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
              Trends, openings and weaknesses appear once you’ve reviewed a game and said which side
              you played. Games where you used hints aren’t counted.
            </p>
            <ButtonLink to="/games" className="mt-4">
              Choose a game to review
            </ButtonLink>
          </Panel>
        ) : (
          <>
            <GameTrends points={points} />
            <div className="grid items-start gap-6 lg:grid-cols-2">
              <Panel title="Recurring mistakes">
                {weaknesses.length > 0 ? (
                  <WeaknessList weaknesses={weaknesses} limit={4} />
                ) : (
                  <Note>No inaccuracies, mistakes or blunders in your reviewed games.</Note>
                )}
              </Panel>
              <div className="flex min-w-0 flex-col gap-6">
                <Openings records={openings} />
                <Panel title="Where you lose ground">
                  <Table
                    caption="Winning chances given away in each part of the game"
                    head={['Part of the game', 'Games', 'Given away per game']}
                    rows={phases.map(({ phase, games, loss }) => [
                      <span key={phase} className="capitalize">
                        {phase}
                      </span>,
                      games,
                      points100(loss),
                    ])}
                  />
                </Panel>
                <Panel title="Endgames in your games">
                  {endings.length === 0 ? (
                    <Note>None of your reviewed games reached an endgame.</Note>
                  ) : (
                    <Table
                      caption="Winning chances given away by kind of endgame"
                      head={['Pieces left', 'Games', 'Given away per game']}
                      rows={endings.map(({ type, games, loss }) => [
                        endingNames[type],
                        games,
                        points100(loss),
                      ])}
                    />
                  )}
                </Panel>
              </div>
            </div>
          </>
        )}

        {motifs.length > 0 && <Tactics records={motifs} />}

        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Panel title="Tactics rating over time">
            {tactics.rating === null ? (
              <Note>
                Appears after {tactics.needed} rated puzzles. You’ve done {tactics.count}.
              </Note>
            ) : (
              <>
                <Note>An estimate after each rated puzzle, on Lichess’s puzzle scale.</Note>
                <div className="mt-3">
                  <RatingChart
                    history={history}
                    label={`Tactics rating after each of ${String(history.length)} rated puzzles, now ${String(tactics.rating)}`}
                  />
                </div>
                <AsTable
                  caption="Your latest ratings, newest first"
                  head={['Puzzle', 'Date', 'Rating']}
                  rows={history
                    .slice(-20)
                    .reverse()
                    .map(({ n, rating, createdAt }) => [n, formatDay(createdAt), rating])}
                />
              </>
            )}
          </Panel>
          <Panel title="Training completed">
            <ul className="mt-3 divide-y divide-line text-sm">
              {completion.map(({ name, done, total }) => (
                <li key={name} className="py-3">
                  <div className="flex justify-between gap-4">
                    <span>{name}</span>
                    <span className="font-medium tabular-nums">
                      {total === 0 ? 'None tried yet' : `${String(done)} of ${String(total)}`}
                    </span>
                  </div>
                  <div aria-hidden className="mt-2 h-1.5 overflow-hidden rounded-full bg-sunken">
                    <div
                      className="h-full rounded-full bg-accent"
                      style={{ width: `${String(total === 0 ? 0 : (done / total) * 100)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
            <Note>
              Known means done once without help. Puzzles are counted out of the ones you’ve tried.
            </Note>
          </Panel>
        </div>

        <Panel title="Training history">
          {attempts === 0 ? (
            <Note>
              Nothing yet. Every puzzle, opening line and endgame you finish is counted here.
            </Note>
          ) : (
            <div className="mt-4">
              <TrainingChart
                weeks={weeks}
                label="Exercises finished in each of the last eight weeks"
              />
              <AsTable
                caption="Exercises finished each week"
                head={['Week of', ...trainingSeries.map(({ name }) => name)]}
                rows={weeks.map((week) => [
                  formatDay(week.start),
                  ...trainingSeries.map(({ key }) => week[key]),
                ])}
              />
            </div>
          )}
        </Panel>
      </div>
    </Page>
  )
}

const endingNames: Record<EndingType, string> = {
  pawns: 'Pawns only',
  rooks: 'Rooks',
  queens: 'Queens',
  minor: 'Bishops and knights',
  mixed: 'Several kinds',
}

const activityNames = {
  games: ['game saved', 'games saved'],
  reviews: ['review', 'reviews'],
  tactics: ['puzzle', 'puzzles'],
  opening: ['opening exercise', 'opening exercises'],
  endgame: ['endgame', 'endgames'],
} as const

const describeActivity = (counts: Omit<Activity, 'day'>) =>
  (Object.keys(activityNames) as (keyof typeof activityNames)[])
    .filter((key) => counts[key] > 0)
    .map((key) => `${String(counts[key])} ${activityNames[key][counts[key] === 1 ? 0 : 1]}`)
    .join(', ')

const points100 = (value: number) => `${value.toFixed(1)} pts`

function Note({ children }: { children: ReactNode }) {
  return <p className="mt-2 text-sm leading-relaxed text-muted">{children}</p>
}

interface RatingProps {
  name: string
  estimate: RatingEstimate
  unit: string
  basis: string
}

function Rating({ name, estimate: { rating, count, needed }, unit, basis }: RatingProps) {
  return (
    <div className="border-t border-line pt-4">
      <dt className="text-sm font-medium">{name}</dt>
      <dd className="mt-1">
        <span className={cx('text-2xl font-semibold', rating === null && 'text-muted')}>
          {rating === null ? <span aria-hidden>–</span> : `About ${String(rating)}`}
        </span>
        <span className="mt-1 block text-sm leading-relaxed text-muted">
          {rating === null
            ? `Not enough to go on: ${String(count)} of ${String(needed)} ${unit}.`
            : basis}
        </span>
      </dd>
    </div>
  )
}

function changeText(
  points: GamePoint[],
  pick: (point: GamePoint) => number,
  format: (value: number) => string,
) {
  const change = recentChange(points, pick)
  if (!change) return 'Ten reviewed games are needed to compare recent form.'
  return `Last five games: ${format(change.recent)}. The five before: ${format(change.earlier)}.`
}

const mistakeColors = {
  blunders: 'var(--blunder)',
  mistakes: 'var(--clock)',
  inaccuracies: 'var(--inaccuracy)',
}

function GameTrends({ points }: { points: GamePoint[] }) {
  const shown = points.slice(-MAX_GAMES)
  const accuracy = average(points.map((point) => point.accuracy)) ?? 0
  const max = Math.max(
    ...shown.flatMap(({ blunders, mistakes, inaccuracies }) => [blunders, mistakes, inaccuracies]),
  )
  const games = points.length === 1 ? 'one game' : `${String(points.length)} games`
  const chart = (pick: keyof typeof mistakeColors) => (
    <section aria-labelledby={`${pick}-title`}>
      <h3 id={`${pick}-title`} className="font-medium capitalize">
        {pick}
      </h3>
      <p className="mt-1 mb-2 text-sm text-muted">
        {(average(points.map((point) => point[pick])) ?? 0).toFixed(1)} per game.{' '}
        {points.length >= 10 &&
          changeText(
            points,
            (point) => point[pick],
            (value) => value.toFixed(1),
          )}
      </p>
      <MistakeChart
        points={shown}
        pick={pick}
        max={max}
        color={mistakeColors[pick]}
        label={`${pick.charAt(0).toUpperCase()}${pick.slice(1)} in each of your last ${String(shown.length)} reviewed games, oldest first`}
      />
    </section>
  )
  return (
    <Panel title="Your games">
      <div className="mt-4 grid gap-x-8 gap-y-6 lg:grid-cols-2">
        <div className="grid content-between gap-6">
          <section aria-labelledby="accuracy-title">
            <h3 id="accuracy-title" className="font-medium">
              Accuracy
            </h3>
            <p className="mt-1 mb-3 text-sm text-muted">
              {accuracy.toFixed(1)}% on average over {games}.{' '}
              {changeText(
                points,
                (point) => point.accuracy,
                (value) => `${value.toFixed(1)}%`,
              )}
            </p>
            <AccuracyChart
              points={shown}
              label={`Accuracy in your last ${String(shown.length)} reviewed games, oldest first`}
            />
          </section>
          {chart('inaccuracies')}
        </div>
        <div className="grid gap-6">
          {chart('blunders')}
          {chart('mistakes')}
        </div>
      </div>
      <AsTable
        caption="Your reviewed games, newest first"
        head={['Game', 'Accuracy', 'Inaccuracies', 'Mistakes', 'Blunders']}
        rows={[...points].reverse().map((point) => [
          <Link
            key={point.gameId}
            to={`/games/${point.gameId}`}
            className="font-medium text-accent underline underline-offset-4"
          >
            {formatDay(point.playedAt)}, {point.opponent}
          </Link>,
          `${point.accuracy.toFixed(1)}%`,
          point.inaccuracies,
          point.mistakes,
          point.blunders,
        ])}
      />
    </Panel>
  )
}

function Openings({ records }: { records: OpeningRecord[] }) {
  return (
    <Panel title="Openings">
      {records.length === 0 ? (
        <Note>None of your reviewed games reached a named opening.</Note>
      ) : (
        <>
          <Note>
            Costliest first over all your games, by winning chances given away in the first ten
            moves. One or two games say little about an opening.
          </Note>
          <Table
            caption="Your results by opening"
            head={['Opening', 'Games', 'Score', 'Given away per game']}
            rows={records
              .slice(0, 8)
              .map(({ family, color, games, score, loss }) => [
                `${family}, as ${colorName(color)}`,
                games,
                score === null ? '–' : `${String(Math.round(score * 100))}%`,
                points100(loss),
              ])}
          />
        </>
      )}
    </Panel>
  )
}

function Tactics({ records }: { records: MotifRecord[] }) {
  return (
    <Panel title="Tactics">
      <Note>
        Missed means you had the chance. Allowed means your opponent got it. Puzzles are counted as
        solved when you found every move first time, without hints.
      </Note>
      <Table
        caption="Tactics in your games and puzzles"
        head={['Tactic', 'Missed', 'Allowed', 'Puzzles solved']}
        rows={records.map(({ motif, missed, allowed, tried, clean }) => [
          <Link
            key={motif}
            to={`/training/tactics?theme=${motif}`}
            className="font-medium text-accent underline underline-offset-4"
          >
            {motifInfo[motif].name}
          </Link>,
          missed,
          allowed,
          tried === 0 ? '–' : `${String(clean)} of ${String(tried)}`,
        ])}
      />
    </Panel>
  )
}

interface TableProps {
  caption: string
  head: string[]
  rows: ReactNode[][]
}

function Table({ caption, head, rows }: TableProps) {
  return (
    <div className="mt-3 overflow-x-auto" tabIndex={0} role="group" aria-label={caption}>
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line">
            {head.map((name, index) => (
              <th
                key={name}
                scope="col"
                className={cx('py-2 font-medium', index === 0 ? 'text-left' : 'pl-4 text-right')}
              >
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map(([first, ...cells], row) => (
            <tr key={row}>
              <th scope="row" className="py-2 text-left font-normal">
                {first}
              </th>
              {cells.map((cell, index) => (
                <td key={index} className="py-2 pl-4 text-right tabular-nums">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function AsTable(props: TableProps) {
  return (
    <details className="mt-4 text-sm">
      <summary className="cursor-pointer font-medium text-muted">Show the numbers</summary>
      <Table {...props} />
    </details>
  )
}
