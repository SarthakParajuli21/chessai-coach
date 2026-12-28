import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { db, setPlayerColor, type SavedGame, type SavedReview } from '@/data/db'
import { usePreferences } from '@/data/preferences'
import { ownReviews } from '@/data/progress'
import { useAnalysisSession } from '@/data/sessions'
import { loadOpeningNames } from '@/data/training'
import { describeEnding } from '@/domain/endings'
import { fenAt, gameFromSans, goTo, statusOf } from '@/domain/game'
import { openingOf, type OpeningNames } from '@/domain/openings'
import { toPgn } from '@/domain/pgn'
import { opposite } from '@/domain/position'
import { findWeaknesses, isMistakeQuality, reviewGame, reviewMove } from '@/domain/review'
import { analyzeGame } from '@/engine/analyzeGame'
import { isAbort, type EngineClient } from '@/engine/engineClient'
import { useEngine } from '@/engine/useEngine'
import { BoardLayout } from '@/ui/BoardLayout'
import { Button, ButtonLink } from '@/ui/Button'
import { Choice } from '@/ui/Choice'
import { downloadText, pgnFileName } from '@/ui/files'
import { EvalBar } from '@/ui/EvalBar'
import { MoveList } from '@/ui/MoveList'
import { Navigation } from '@/ui/Navigation'
import { Page } from '@/ui/Page'
import { Panel } from '@/ui/Panel'
import { PlayableBoard } from '@/ui/PlayableBoard'
import { CoachCard } from './CoachCard'
import { EvalGraph } from './EvalGraph'
import { GamePuzzles } from './GamePuzzles'
import { ReviewSummary } from './ReviewSummary'
import { WeaknessList } from './WeaknessList'

export function ReviewPage() {
  const { gameId = '' } = useParams()
  const data = useLiveQuery(async () => {
    try {
      const [game, review] = await Promise.all([db.games.get(gameId), db.reviews.get(gameId)])
      return { game, review }
    } catch {
      return { game: undefined, review: undefined }
    }
  }, [gameId])

  if (!data) return <Page title="Review">{null}</Page>
  if (!data.game) {
    return (
      <Page title="Game not found" intro="It may have been deleted, or saved in another browser.">
        <ButtonLink to="/games">See all games</ButtonLink>
      </Page>
    )
  }
  return <GameReview key={gameId} saved={data.game} review={data.review} />
}

const depths = [
  { value: '10', label: 'Quick' },
  { value: '14', label: 'Standard' },
  { value: '18', label: 'Deep' },
]

function GameReview({ saved, review }: { saved: SavedGame; review: SavedReview | undefined }) {
  const navigate = useNavigate()
  // One engine for the whole page. Its queue keeps the review and the puzzle search apart.
  const engine = useEngine()
  const [search, setSearch] = useSearchParams()
  const openInAnalysis = useAnalysisSession((state) => state.openGame)
  const [orientation, setOrientation] = useState(saved.playerColor ?? 'w')
  const [betterAt, setBetterAt] = useState<number | null>(null)

  const full = useMemo(() => gameFromSans(saved.startFen, saved.sans), [saved.startFen, saved.sans])
  // Kept in the address, so links to a move work and going back returns to the same place.
  const game = goTo(full, Math.trunc(Number(search.get('ply'))) || 0)
  const { ply } = game
  const setPly = (next: number) => {
    setBetterAt(null)
    setSearch(next === 0 ? {} : { ply: String(next) }, { replace: true, preventScrollReset: true })
  }
  const step = (change: number) => {
    // The address changes at once, while this component may not have redrawn yet.
    const query = new URLSearchParams(window.location.hash.split('?')[1])
    const current = Number(query.get('ply')) || 0
    setPly(goTo(full, current + change).ply)
  }

  const level = usePreferences((state) => state.coachLevel)
  // Worded when shown, so changing the level changes every explanation at once.
  const move = useMemo(
    () => (review && ply > 0 ? reviewMove(full, review.evals, ply - 1, level) : undefined),
    [review, full, ply, level],
  )
  const evaluation = review?.evals[ply]
  const showingBetter = betterAt === ply
  const better = showingBetter ? review?.evals[ply - 1]?.lines[0]?.pv[0] : undefined
  const ending = describeEnding(statusOf(full), null)
  const nextMistake = review?.moves.find(
    (candidate) =>
      candidate.ply > ply &&
      isMistakeQuality(candidate.quality) &&
      (!saved.playerColor || candidate.color === saved.playerColor),
  )
  const habits = useLiveQuery(async () => {
    const [games, reviews] = await Promise.all([db.games.toArray(), db.reviews.toArray()])
    return findWeaknesses(ownReviews(games, reviews))
  })
  // "Positional" only means that no cause was found, so repeats of it aren't a pattern.
  const habit = habits?.find(
    ({ theme }) =>
      theme !== 'positional' &&
      theme === move?.explanation.theme &&
      move.color === saved.playerColor &&
      isMistakeQuality(move.quality),
  )
  const [names, setNames] = useState<OpeningNames | null>(null)
  useEffect(() => {
    void loadOpeningNames().then(setNames)
  }, [])
  const opening = names && openingOf(full.moves, names)
  const weaknesses =
    review && saved.playerColor
      ? findWeaknesses([{ gameId: saved.id, playerColor: saved.playerColor, moves: review.moves }])
      : []

  return (
    <Page
      title={`${saved.white} – ${saved.black}`}
      intro={[
        saved.result === '*' ? 'Unfinished game.' : `Result: ${saved.result}.`,
        ending,
        opening && `Opening: ${opening}.`,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <BoardLayout
        board={
          <>
            <div className="flex gap-2 sm:gap-3">
              {review && (
                <EvalBar
                  score={(better ? review.evals[ply - 1] : evaluation)?.score ?? null}
                  orientation={orientation}
                />
              )}
              <div className="min-w-0 flex-1">
                <PlayableBoard
                  fen={better ? fenAt(game, ply - 1) : fenAt(game)}
                  orientation={orientation}
                  movable={null}
                  onMove={() => undefined}
                  lastMove={better ? undefined : game.moves[ply - 1]}
                  arrows={better ? [{ from: better.slice(0, 2), to: better.slice(2, 4) }] : []}
                />
              </div>
            </div>
            <Navigation
              ply={ply}
              total={full.moves.length}
              onGoTo={setPly}
              onStep={step}
              onFlip={() => {
                setOrientation(opposite(orientation))
              }}
            />
          </>
        }
        below={
          review && (
            <>
              <Panel title="How the game went">
                <div className="mt-3">
                  <EvalGraph
                    startFen={saved.startFen}
                    evals={review.evals}
                    moves={review.moves}
                    ply={ply}
                    onSelect={setPly}
                  />
                </div>
              </Panel>
              <Panel title="What to practice">
                {weaknesses.length > 0 ? (
                  <WeaknessList weaknesses={weaknesses} />
                ) : (
                  <p className="mt-2 text-sm leading-relaxed text-muted">
                    {saved.playerColor
                      ? 'No inaccuracies, mistakes or blunders from you in this game.'
                      : 'Say which side you played below to see what to work on.'}
                  </p>
                )}
              </Panel>
              {saved.playerColor && <GamePuzzles engine={engine} saved={saved} review={review} />}
            </>
          )
        }
      >
        {review ? (
          <>
            <CoachCard
              startFen={saved.startFen}
              move={move}
              previous={review.evals[ply - 1]}
              evaluation={evaluation}
              fenBefore={fenAt(game, ply - 1)}
              habit={habit}
              showingBetter={showingBetter}
              onShowBetter={(show) => {
                setBetterAt(show ? ply : null)
              }}
            />
            {nextMistake && (
              <Button
                onClick={() => {
                  setPly(nextMistake.ply)
                }}
              >
                {saved.playerColor ? 'Go to your next mistake' : 'Go to the next mistake'}
              </Button>
            )}
          </>
        ) : (
          <AnalyzePanel engine={engine} saved={saved} title="Review this game" />
        )}

        <Panel title="Moves">
          <div className="mt-3">
            <MoveList
              game={game}
              onSelect={setPly}
              {...(review && { marks: review.moves.map(({ quality }) => quality) })}
            />
          </div>
        </Panel>

        {review && (
          <Panel title="Summary">
            <ReviewSummary game={saved} review={review} />
          </Panel>
        )}

        <Panel title="This game">
          <div className="mt-4 flex flex-col gap-4">
            <Choice
              legend="You played"
              name="player-color"
              value={saved.playerColor ?? 'none'}
              onChange={(value) => {
                void setPlayerColor(saved.id, value === 'none' ? null : value)
              }}
              options={[
                { value: 'w', label: 'White' },
                { value: 'b', label: 'Black' },
                { value: 'none', label: 'Neither' },
              ]}
            />
            <Button
              variant="secondary"
              onClick={() => {
                openInAnalysis(game)
                void navigate('/analysis')
              }}
            >
              Open in analysis
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                downloadText(pgnFileName(saved.white, saved.black), toPgn(full, saved))
              }}
            >
              Download PGN
            </Button>
          </div>
        </Panel>
        {review && (
          <AnalyzePanel
            engine={engine}
            saved={saved}
            title="Review again"
            previousDepth={review.depth}
          />
        )}
      </BoardLayout>
    </Page>
  )
}

function AnalyzePanel({
  engine,
  saved,
  title,
  previousDepth,
}: {
  engine: EngineClient | null
  saved: SavedGame
  title: string
  previousDepth?: number
}) {
  const [depth, setDepth] = useState(String(previousDepth ?? 14))
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const controller = useRef<AbortController | null>(null)
  // The engine outlives this panel, so a review has to be stopped with it.
  useEffect(() => () => controller.current?.abort(), [])

  const run = async () => {
    if (!engine) return
    const abort = new AbortController()
    controller.current = abort
    setError(null)
    setProgress({ done: 0, total: saved.sans.length + 1 })
    try {
      const game = gameFromSans(saved.startFen, saved.sans)
      const analyzed = await analyzeGame(engine, game, {
        gameId: saved.id,
        depth: Number(depth),
        signal: abort.signal,
        onProgress: (done, total) => {
          setProgress({ done, total })
        },
      })
      // The far end of a line is never shown, so there is no need to keep it.
      const evals = analyzed.map(({ score, lines }) => ({
        score,
        lines: lines.map((line) => ({ ...line, pv: line.pv.slice(0, 12) })),
      }))
      const review: SavedReview = {
        gameId: saved.id,
        depth: Number(depth),
        createdAt: Date.now(),
        evals,
        moves: reviewGame(game, evals),
      }
      await db.reviews.put(review)
    } catch (error) {
      if (!isAbort(error)) {
        setError(error instanceof Error ? error.message : 'The review couldn’t be finished.')
      }
    }
    setProgress(null)
  }

  return (
    <Panel title={title}>
      {progress ? (
        <div className="mt-3">
          <p className="text-sm text-muted">
            Checking position {Math.min(progress.done + 1, progress.total)} of {progress.total}.
            Leaving this page stops the review.
          </p>
          <progress
            aria-label="Review progress"
            value={progress.done}
            max={progress.total}
            className="mt-3 h-2 w-full accent-(--accent)"
          />
          <Button
            variant="secondary"
            className="mt-3 w-full"
            onClick={() => controller.current?.abort()}
          >
            Stop
          </Button>
        </div>
      ) : (
        <div className="mt-3 flex flex-col gap-4">
          {!previousDepth && (
            <p className="text-sm leading-relaxed text-muted">
              Stockfish checks every move, then the coach explains what went well and what didn’t.
            </p>
          )}
          <Choice
            legend="How thorough?"
            name="review-depth"
            value={depth}
            onChange={setDepth}
            options={depths}
          />
          {error && (
            <p role="alert" className="text-sm text-blunder">
              {error}
            </p>
          )}
          <Button
            variant={previousDepth ? 'secondary' : 'primary'}
            disabled={!engine}
            onClick={() => void run()}
          >
            {previousDepth ? 'Review again' : 'Start review'}
          </Button>
        </div>
      )}
    </Panel>
  )
}
