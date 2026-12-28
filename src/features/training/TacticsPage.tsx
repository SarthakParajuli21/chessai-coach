import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useAnalysisSession } from '@/data/sessions'
import {
  markSolved,
  nextPuzzle,
  recordAttempt,
  type NextPuzzle,
  type PuzzleSource,
} from '@/data/training'
import { lineToSan } from '@/domain/coaching'
import { newGame } from '@/domain/game'
import { isMotif, motifInfo, motifs } from '@/domain/motifs'
import { colorName, opposite, pieceNames, turnOf } from '@/domain/position'
import type { Difficulty, Puzzle } from '@/domain/puzzles'
import { BoardLayout } from '@/ui/BoardLayout'
import { Button, ButtonLink } from '@/ui/Button'
import { Choice } from '@/ui/Choice'
import { MoveInput } from '@/ui/MoveInput'
import { Navigation } from '@/ui/Navigation'
import { Page } from '@/ui/Page'
import { Panel } from '@/ui/Panel'
import { PlayableBoard } from '@/ui/PlayableBoard'
import { useLineTrainer, type TrainerResult } from './useLineTrainer'

const sources: { value: PuzzleSource; label: string }[] = [
  { value: 'recommended', label: 'Recommended for you' },
  { value: 'games', label: 'From my games' },
  { value: 'due', label: 'Due for another try' },
  ...motifs.map((motif) => ({ value: motif, label: motifInfo[motif].name })),
]

const parseSource = (value: string | null): PuzzleSource =>
  value === 'games' || value === 'due' || (value && isMotif(value)) ? value : 'recommended'

const emptyText = (source: PuzzleSource) => {
  if (source === 'games') {
    return 'You’ve tried every puzzle from your games. Review another game to look for more.'
  }
  if (source === 'due') return 'Nothing is due. Puzzles you miss come back here after a day.'
  return 'You’ve solved every puzzle of this kind.'
}

type Loaded = { key: string; next: NextPuzzle | null } | { key: string; failed: true }

export function TacticsPage() {
  const [search, setSearch] = useSearchParams()
  const source = parseSource(search.get('theme'))
  const [difficulty, setDifficulty] = useState<Difficulty>('normal')
  const [round, setRound] = useState(0)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const key = `${source} ${difficulty} ${String(round)}`

  useEffect(() => {
    let current = true
    nextPuzzle(source, difficulty).then(
      (next) => {
        if (current) setLoaded({ key, next })
      },
      () => {
        if (current) setLoaded({ key, failed: true })
      },
    )
    return () => {
      current = false
    }
  }, [source, difficulty, key])

  const settings = (
    <Panel title="Choose puzzles">
      <label className="mt-4 block text-sm font-medium">
        Kind
        <select
          value={source}
          onChange={({ target }) => {
            setSearch(target.value === 'recommended' ? {} : { theme: target.value }, {
              replace: true,
              preventScrollReset: true,
            })
          }}
          className="mt-2 min-h-11 w-full rounded-lg border border-line bg-surface px-3 text-sm font-normal"
        >
          {sources.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <div className="mt-4">
        <Choice
          legend="Difficulty"
          name="difficulty"
          value={difficulty}
          onChange={setDifficulty}
          options={[
            { value: 'easy', label: 'Easier' },
            { value: 'normal', label: 'My level' },
            { value: 'hard', label: 'Harder' },
          ]}
        />
        <p className="mt-3 text-sm text-muted">
          Library puzzles follow your tactics rating. Puzzles from your own games have no rating.
        </p>
      </div>
    </Panel>
  )

  const ready = loaded?.key === key ? loaded : null
  return (
    <Page title="Tactics">
      {ready && 'next' in ready && ready.next ? (
        <PuzzleBoard
          key={key}
          {...ready.next}
          onNext={() => {
            setRound(round + 1)
          }}
        >
          {settings}
        </PuzzleBoard>
      ) : (
        <div className="flex min-h-dvh max-w-xl flex-col gap-4">
          {ready && (
            <Panel title={'failed' in ready ? 'Puzzles couldn’t be loaded' : 'Nothing to solve'}>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                {'failed' in ready
                  ? 'Reload the page. If that doesn’t help, your browser may be blocking storage.'
                  : emptyText(source)}
              </p>
              {'next' in ready && (
                <ButtonLink to="/training/tactics" variant="secondary" className="mt-4">
                  Recommended puzzles
                </ButtonLink>
              )}
            </Panel>
          )}
          {ready && settings}
        </div>
      )}
    </Page>
  )
}

interface PuzzleBoardProps extends NextPuzzle {
  onNext: () => void
  children: ReactNode
}

function PuzzleBoard({ puzzle, why, onNext, children }: PuzzleBoardProps) {
  const side = turnOf(puzzle.fen)
  const [orientation, setOrientation] = useState(side)
  const [rating, setRating] = useState<number | null>(null)
  const [saveFailed, setSaveFailed] = useState(false)
  /** The saved attempt's id, or null if saving failed. */
  const recorded = useRef<Promise<number | null> | null>(null)

  // Counted at the first mistake, so leaving a puzzle halfway doesn't hide it.
  const record = (result: TrainerResult) => {
    if (recorded.current) {
      if (!result.solved) return
      // Solved after a mistake. The first save may still be on its way.
      recorded.current
        .then((id) => (id === null ? undefined : markSolved(id)))
        .catch(() => {
          setSaveFailed(true)
        })
      return
    }
    recorded.current = recordAttempt({
      kind: 'tactics',
      itemId: puzzle.id,
      motifs: puzzle.motifs,
      puzzleRating: puzzle.rating,
      ...result,
    }).then(
      ({ id, ratingAfter }) => {
        setRating(ratingAfter)
        return id
      },
      () => {
        setSaveFailed(true)
        return null
      },
    )
  }

  const trainer = useLineTrainer({
    startFen: puzzle.fen,
    moves: puzzle.solution,
    side,
    acceptMates: true,
    onMistake: () => {
      record({ solved: false, hinted: false, mistaken: true })
    },
    onFinish: record,
  })
  const { game, expected, hint, finish, wrong, usersTurn } = trainer
  const theme = puzzle.motifs.map((motif) => motifInfo[motif].name.toLowerCase()).join(', ')
  const hints = [
    theme ? `Look for: ${theme}.` : 'Look at every check and capture first.',
    expected && `Move your ${pieceNames[expected.piece]} on ${expected.from}.`,
  ]

  return (
    <BoardLayout
      board={
        <>
          <PlayableBoard
            fen={game.moves[game.ply - 1]?.fen ?? game.startFen}
            orientation={orientation}
            movable={usersTurn ? side : null}
            onMove={trainer.play}
            lastMove={game.moves[game.ply - 1] ?? puzzle.lead ?? undefined}
            highlight={hint >= 2 ? (expected?.from ?? null) : null}
          />
          {finish && (
            <Navigation
              ply={game.ply}
              total={game.moves.length}
              onGoTo={trainer.goToPly}
              onStep={trainer.stepBy}
              onFlip={() => {
                setOrientation(opposite(orientation))
              }}
            />
          )}
        </>
      }
    >
      <section aria-label="Puzzle" className="rounded-xl bg-accent-soft p-5">
        <div aria-live="polite">
          <p className="text-lg font-semibold tracking-tight">
            {finish === 'solved'
              ? trainer.helped
                ? 'Solved, with some help.'
                : 'Solved.'
              : finish === 'shown'
                ? 'Here is the solution.'
                : wrong
                  ? `${wrong} isn’t it. Try again.`
                  : game.ply > 0
                    ? 'Right. Keep going.'
                    : `Find the best move for ${colorName(side)}.`}
          </p>
          {finish ? (
            <Solution puzzle={puzzle} rating={rating} />
          ) : (
            <p className="mt-1 text-sm leading-relaxed text-muted">{why}</p>
          )}
          {!finish &&
            hints.slice(0, hint).map((text) => (
              <p key={text} className="mt-3 text-sm leading-relaxed">
                {text}
              </p>
            ))}
        </div>
        {saveFailed && (
          <p role="alert" className="mt-3 text-sm text-blunder">
            This result couldn’t be saved. Your browser may be blocking storage.
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          {finish ? (
            <Button onClick={onNext}>Next puzzle</Button>
          ) : (
            <>
              <Button
                variant="secondary"
                disabled={!usersTurn || hint >= 2}
                onClick={trainer.askHint}
              >
                {hint === 0 ? 'Hint' : 'Another hint'}
              </Button>
              <Button variant="secondary" disabled={!usersTurn} onClick={trainer.giveUp}>
                Show the solution
              </Button>
            </>
          )}
        </div>
      </section>
      {usersTurn && (
        <Panel title="Your move">
          <div className="mt-3">
            <MoveInput onSubmit={trainer.play} />
          </div>
        </Panel>
      )}
      {children}
    </BoardLayout>
  )
}

function Solution({ puzzle, rating }: { puzzle: Puzzle; rating: number | null }) {
  const navigate = useNavigate()
  const openGame = useAnalysisSession((state) => state.openGame)
  return (
    <div className="mt-1 text-sm leading-relaxed">
      <p>
        <span className="font-medium">Solution:</span>{' '}
        {lineToSan(puzzle.fen, puzzle.solution).join(' ')}
      </p>
      {puzzle.motifs.map((motif) => (
        <p key={motif} className="mt-1 text-muted">
          <span className="font-medium text-ink">{motifInfo[motif].name}:</span>{' '}
          {motifInfo[motif].meaning}.
        </p>
      ))}
      {rating !== null && <p className="mt-1 text-muted">Your tactics rating is now {rating}.</p>}
      <p className="mt-2 flex flex-wrap gap-x-4">
        {puzzle.origin && (
          <Link
            to={`/games/${puzzle.origin.gameId}?ply=${String(puzzle.origin.ply)}`}
            className="font-medium text-accent underline underline-offset-4"
          >
            See it in the game
          </Link>
        )}
        <button
          type="button"
          onClick={() => {
            openGame(newGame(puzzle.fen))
            void navigate('/analysis')
          }}
          className="font-medium text-accent underline underline-offset-4"
        >
          Analyze this position
        </button>
      </p>
    </div>
  )
}
