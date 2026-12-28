import { Check } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { useParams } from 'react-router'
import { openingMistakes } from '@/content/openingMistakes'
import { usePreferences } from '@/data/preferences'
import { recordAttempt } from '@/data/training'
import { fenAt, gameFromSans, moveLabel, type Game } from '@/domain/game'
import { lineId, lineMoves, mistakeId, type Repertoire } from '@/domain/openings'
import { opposite, pieceNames, START_FEN, turnOf } from '@/domain/position'
import { BoardLayout } from '@/ui/BoardLayout'
import { Button, ButtonLink } from '@/ui/Button'
import { cx } from '@/ui/cx'
import { MoveInput } from '@/ui/MoveInput'
import { MoveList } from '@/ui/MoveList'
import { Navigation } from '@/ui/Navigation'
import { Page } from '@/ui/Page'
import { Panel } from '@/ui/Panel'
import { PlayableBoard } from '@/ui/PlayableBoard'
import { useLineTrainer, type TrainerResult } from './useLineTrainer'
import {
  describeProgress,
  useLineProgress,
  useRepertoire,
  type LineProgress,
} from './useTrainingData'

type Mode = 'learn' | 'practice'

export function OpeningPage() {
  const { openingId } = useParams()
  const repertoire = useRepertoire()
  const progress = useLineProgress()
  if (!repertoire || !progress) return <Page title="Openings">{null}</Page>
  const opening = repertoire.find(({ id }) => id === openingId)
  return opening ? (
    <OpeningTrainer key={opening.id} opening={opening} progress={progress} />
  ) : (
    <Page title="Opening not found">
      <ButtonLink to="/training/openings">See all openings</ButtonLink>
    </Page>
  )
}

/** A line of the opening, or the answer to a typical mistake in it. */
interface Exercise {
  id: string
  name: string
  startFen: string
  /** UCI notation. */
  moves: string[]
  /** For answers to mistakes: the moves that led there, and what is wrong with the last one. */
  mistake?: { lead: string; san: string; why: string }
}

function exercisesOf(opening: Repertoire): Exercise[] {
  const lines = opening.lines.map(({ name, moves }, index) => ({
    id: lineId(opening, index),
    name: shortName(name),
    startFen: START_FEN,
    moves: lineMoves(moves),
  }))
  const mistakes = openingMistakes
    .filter(({ openingId }) => openingId === opening.id)
    .map(({ moves, mistake, punish, why }, index) => {
      const before = moves.split(' ')
      const game = gameFromSans(START_FEN, [...before, mistake])
      const startFen = fenAt(game)
      return {
        id: mistakeId(opening, index),
        name: `Punish ${moveLabel(START_FEN, before.length)} ${mistake}`,
        startFen,
        moves: gameFromSans(startFen, punish.split(' ')).moves.map(({ uci }) => uci),
        mistake: { lead: movesText(game), san: mistake, why },
      }
    })
  return [...lines, ...mistakes]
}

function OpeningTrainer({ opening, progress }: { opening: Repertoire; progress: LineProgress }) {
  const exercises = useMemo(() => exercisesOf(opening), [opening])
  const { repertoire, setInRepertoire } = usePreferences()
  const chosen = repertoire.includes(opening.id)
  const modeFor = (index: number): Mode => {
    const exercise = exercises[index]
    return exercise && (exercise.mistake || progress.tried.has(exercise.id)) ? 'practice' : 'learn'
  }
  // Fixed when chosen, so that finishing a line doesn't switch what is on the board.
  const [current, setCurrent] = useState(() => {
    const due = exercises.findIndex(({ id }) => progress.due.has(id))
    const index =
      due >= 0
        ? due
        : Math.max(
            0,
            exercises.findIndex(({ id }) => !progress.known.has(id)),
          )
    return { index, mode: modeFor(index), round: 0 }
  })
  const open = (index: number, mode = modeFor(index)) => {
    setCurrent({ index, mode, round: current.round + 1 })
  }
  const exercise = exercises[current.index]
  if (!exercise) return null
  const list = (mistakes: boolean) => (
    <ol className="mt-3 divide-y divide-line">
      {exercises.map(
        ({ id, name, mistake }, index) =>
          Boolean(mistake) === mistakes && (
            <li key={id}>
              <button
                type="button"
                aria-current={index === current.index}
                onClick={() => {
                  open(index)
                }}
                className={cx(
                  'w-full py-3 text-left text-sm hover:text-accent',
                  index === current.index && 'font-semibold text-accent',
                )}
              >
                {name}
                <span className="mt-0.5 block font-normal text-muted">
                  {describeProgress(id, progress)}
                </span>
              </button>
            </li>
          ),
      )}
    </ol>
  )

  return (
    <Page title={opening.title} intro={opening.idea}>
      <LineBoard
        key={current.round}
        opening={opening}
        exercise={exercise}
        learning={current.mode === 'learn'}
        onPractice={() => {
          open(current.index, 'practice')
        }}
        onLearn={() => {
          open(current.index, 'learn')
        }}
        onNext={() => {
          open((current.index + 1) % exercises.length)
        }}
      >
        <Panel title="Lines">
          {list(false)}
          <Button
            variant="secondary"
            aria-pressed={chosen}
            className="mt-3 w-full"
            onClick={() => {
              setInRepertoire(opening.id, !chosen)
            }}
          >
            {chosen && <Check aria-hidden size={16} />}
            {chosen ? 'In my repertoire' : 'Add to my repertoire'}
          </Button>
        </Panel>
        {exercises.some(({ mistake }) => mistake) && (
          <Panel title="Typical mistakes">
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Moves by either side that look natural and lose something. Find the answer.
            </p>
            {list(true)}
          </Panel>
        )}
      </LineBoard>
    </Page>
  )
}

const movesText = (game: Game) =>
  game.moves
    .map(({ san }, index) => (index % 2 === 0 ? `${moveLabel(START_FEN, index)} ${san}` : san))
    .join(' ')

/** The variation on its own, because the page title already names the opening. */
const shortName = (name: string) => name.split(': ').slice(1).join(': ') || 'Main line'

interface LineBoardProps {
  opening: Repertoire
  exercise: Exercise
  learning: boolean
  onPractice: () => void
  onLearn: () => void
  onNext: () => void
  children: ReactNode
}

function LineBoard({
  opening,
  exercise,
  learning,
  onPractice,
  onLearn,
  onNext,
  children,
}: LineBoardProps) {
  const { id, name, startFen, moves, mistake } = exercise
  // Mistakes can be the user's own, and then the answer is played from the other side.
  const side = mistake ? turnOf(startFen) : opening.side
  const [orientation, setOrientation] = useState(side)
  const [saveFailed, setSaveFailed] = useState(false)

  const finishLine = (result: TrainerResult) => {
    // Following the arrows teaches the line but proves nothing.
    if (learning) return
    recordAttempt({
      kind: 'opening',
      itemId: id,
      motifs: [],
      puzzleRating: null,
      ...result,
    }).catch(() => {
      setSaveFailed(true)
    })
  }
  const trainer = useLineTrainer({ startFen, moves, side, onFinish: finishLine })
  const { game, expected, hint, finish, wrong, usersTurn } = trainer
  const showArrow = expected && (learning || hint >= 2)

  const message = finish
    ? mistake
      ? finish === 'shown'
        ? 'Here is the answer.'
        : trainer.helped
          ? 'That’s the answer, with some help.'
          : 'That’s the answer.'
      : learning
        ? 'That’s the whole line. Now try it from memory.'
        : finish === 'shown'
          ? 'Here is the line.'
          : !trainer.helped
            ? 'The whole line from memory.'
            : 'You reached the end, with some help.'
    : wrong
      ? mistake
        ? `${wrong} isn’t the answer.`
        : `${wrong} isn’t the move in this line.`
      : usersTurn
        ? learning
          ? 'Play the move shown by the arrow.'
          : mistake
            ? `${mistake.san} is a mistake. What is the answer?`
            : 'What do you play here?'
        : 'The reply is coming…'

  return (
    <BoardLayout
      board={
        <>
          <PlayableBoard
            fen={game.moves[game.ply - 1]?.fen ?? game.startFen}
            orientation={orientation}
            movable={usersTurn ? side : null}
            onMove={trainer.play}
            lastMove={game.moves[game.ply - 1]}
            highlight={hint >= 1 ? (expected?.from ?? null) : null}
            arrows={showArrow ? [{ from: expected.from, to: expected.to }] : []}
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
      <section aria-label="Practice" className="rounded-xl bg-accent-soft p-5">
        <p className="text-sm font-medium text-muted">{name}</p>
        <div aria-live="polite">
          <p className="mt-1 text-lg font-semibold tracking-tight">{message}</p>
          {mistake && !finish && (
            <p className="mt-1 text-sm leading-relaxed text-muted">After {mistake.lead}.</p>
          )}
          {mistake && finish && (
            <p className="mt-1 text-sm leading-relaxed">{mistake.why} Checked with Stockfish.</p>
          )}
          {wrong && !finish && (
            <p className="mt-1 text-sm leading-relaxed text-muted">
              {mistake
                ? 'There is a stronger move. Try again.'
                : 'It may be playable, but this line goes another way. Try again.'}
            </p>
          )}
          {hint >= 1 && expected && (
            <p className="mt-2 text-sm">
              {hint === 1
                ? `Move your ${pieceNames[expected.piece]} on ${expected.from}.`
                : `${moveLabel(startFen, game.ply)} ${expected.san}`}
            </p>
          )}
        </div>
        {saveFailed && (
          <p role="alert" className="mt-3 text-sm text-blunder">
            This result couldn’t be saved. Your browser may be blocking storage.
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          {finish ? (
            <>
              <Button onClick={learning ? onPractice : onNext}>
                {learning ? 'Try it from memory' : mistake ? 'Next' : 'Next line'}
              </Button>
              {!learning && (
                <Button variant="secondary" onClick={onPractice}>
                  Again
                </Button>
              )}
            </>
          ) : learning ? (
            <Button variant="secondary" onClick={onPractice}>
              Skip to practice
            </Button>
          ) : (
            <>
              <Button
                variant="secondary"
                disabled={!usersTurn || hint >= 2}
                onClick={trainer.askHint}
              >
                {hint === 0 ? 'Hint' : 'Show the move'}
              </Button>
              {mistake ? (
                <Button variant="secondary" onClick={trainer.giveUp}>
                  Show the answer
                </Button>
              ) : (
                <Button variant="secondary" onClick={onLearn}>
                  Learn the line
                </Button>
              )}
            </>
          )}
        </div>
      </section>
      <Panel title="Moves">
        <div className="mt-3">
          <MoveList
            game={finish ? game : { ...game, moves: game.moves.slice(0, game.ply) }}
            onSelect={(ply) => {
              if (finish) trainer.goToPly(ply)
            }}
          />
        </div>
        {usersTurn && (
          <div className="mt-4">
            <MoveInput onSubmit={trainer.play} />
          </div>
        )}
      </Panel>
      {children}
    </BoardLayout>
  )
}
