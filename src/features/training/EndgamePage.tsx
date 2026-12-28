import { useCallback, useState } from 'react'
import { useParams } from 'react-router'
import { endgames, type Endgame } from '@/content/endgames'
import { recordAttempt } from '@/data/training'
import { describeEnding } from '@/domain/endings'
import { endgameOutcome, HOLD_MOVES } from '@/domain/endgames'
import { fenAt, goTo, newGame, playMove, statusOf, type Game, type MoveInput } from '@/domain/game'
import { colorName, opposite, turnOf } from '@/domain/position'
import type { Level } from '@/engine/levels'
import { useEngine } from '@/engine/useEngine'
import { useHint } from '@/features/play/useHint'
import { useOpponent } from '@/features/play/useOpponent'
import { BoardLayout } from '@/ui/BoardLayout'
import { Button, ButtonLink } from '@/ui/Button'
import { MoveInput as MoveField } from '@/ui/MoveInput'
import { MoveList } from '@/ui/MoveList'
import { Navigation } from '@/ui/Navigation'
import { Page } from '@/ui/Page'
import { Panel } from '@/ui/Panel'
import { PlayableBoard } from '@/ui/PlayableBoard'

/** Full strength, but quick: these positions are small. */
const opponent: Level = {
  id: 'endgame',
  name: 'Full strength',
  description: '',
  rating: null,
  randomMoves: 0,
  search: { depth: 20, moveTime: 600 },
}

export function EndgamePage() {
  const { endgameId } = useParams()
  const [round, setRound] = useState(0)
  const endgame = endgames.find(({ id }) => id === endgameId)
  if (!endgame) {
    return (
      <Page title="Endgame not found">
        <ButtonLink to="/training/endgames">See all endgames</ButtonLink>
      </Page>
    )
  }
  return (
    <Page title={endgame.title} intro={endgame.idea}>
      <EndgameBoard
        key={`${endgame.id} ${String(round)}`}
        id={`${endgame.id} ${String(round)}`}
        endgame={endgame}
        onRestart={() => {
          setRound(round + 1)
        }}
      />
    </Page>
  )
}

interface EndgameBoardProps {
  id: string
  endgame: Endgame
  onRestart: () => void
}

function EndgameBoard({ id, endgame, onRestart }: EndgameBoardProps) {
  const { side, goal, fen } = endgame
  const [game, setGame] = useState(() => newGame(fen))
  const [orientation, setOrientation] = useState(side)
  const [helped, setHelped] = useState(false)
  const [showTip, setShowTip] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const engine = useEngine()

  // Judged on the whole game, so looking back doesn't undo the result.
  const latest = goTo(game, game.moves.length)
  const outcome = endgameOutcome(latest, goal, side)
  const turn = turnOf(fenAt(game))
  const atEnd = game.ply === game.moves.length

  const advance = useCallback(
    (next: Game) => {
      setGame(next)
      const result = endgameOutcome(next, goal, side)
      if (!result.over) return
      recordAttempt({
        kind: 'endgame',
        itemId: endgame.id,
        motifs: [],
        puzzleRating: null,
        solved: result.success,
        hinted: helped,
        mistaken: !result.success,
      }).catch(() => {
        setSaveFailed(true)
      })
    },
    [endgame.id, goal, side, helped],
  )
  const thinking = !outcome.over && atEnd && turn !== side
  const { error, retry } = useOpponent(engine, thinking, id, game, opponent, advance)
  const hint = useHint(engine, id, game)

  const canPlay = !outcome.over && atEnd && turn === side
  const move = (input: MoveInput | string) => {
    const next = canPlay ? playMove(game, input) : null
    if (next) advance(next)
    return next !== null
  }
  const held = latest.moves.filter(({ color }) => color === side).length

  return (
    <BoardLayout
      board={
        <>
          <PlayableBoard
            fen={fenAt(game)}
            orientation={orientation}
            movable={canPlay ? side : null}
            onMove={move}
            lastMove={game.moves[game.ply - 1]}
            arrows={hint.arrow ? [hint.arrow] : []}
          />
          <Navigation
            ply={game.ply}
            total={game.moves.length}
            onGoTo={(ply) => {
              setGame(goTo(game, ply))
            }}
            onStep={(change) => {
              setGame((current) => goTo(current, current.ply + change))
            }}
            onFlip={() => {
              setOrientation(opposite(orientation))
            }}
          />
        </>
      }
    >
      <section aria-label="Exercise" className="rounded-xl bg-accent-soft p-5">
        <div aria-live="polite">
          <p className="text-lg font-semibold tracking-tight">
            {outcome.over
              ? outcome.success
                ? goal === 'win'
                  ? 'Won.'
                  : 'Held.'
                : goal === 'win'
                  ? 'The win got away.'
                  : 'The draw got away.'
              : `Play ${colorName(side)} and ${goal === 'win' ? 'win' : 'hold the draw'}.`}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            {outcome.over
              ? (describeEnding(statusOf(latest), null) ??
                `You kept the draw for ${String(HOLD_MOVES)} moves.`)
              : thinking
                ? 'Stockfish is thinking…'
                : goal === 'draw'
                  ? `Stockfish plays at full strength. Hold for ${String(HOLD_MOVES)} moves; you have made ${String(held)}.`
                  : 'Stockfish defends at full strength.'}
          </p>
          {showTip && <p className="mt-3 text-sm leading-relaxed">{endgame.hint}</p>}
        </div>
        {error && (
          <div role="alert" className="mt-3">
            <p className="text-sm text-blunder">{error}</p>
            <Button variant="secondary" className="mt-3" onClick={retry}>
              Try again
            </Button>
          </div>
        )}
        {hint.failed && (
          <p role="alert" className="mt-3 text-sm text-blunder">
            The engine couldn’t give a hint. Try again.
          </p>
        )}
        {saveFailed && (
          <p role="alert" className="mt-3 text-sm text-blunder">
            This result couldn’t be saved. Your browser may be blocking storage.
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          {outcome.over ? (
            <>
              <Button onClick={onRestart}>{outcome.success ? 'Play it again' : 'Try again'}</Button>
              <ButtonLink to="/training/endgames" variant="secondary">
                All endgames
              </ButtonLink>
            </>
          ) : (
            <>
              <Button
                variant="secondary"
                disabled={!canPlay || hint.loading}
                onClick={() => {
                  if (showTip) {
                    setHelped(true)
                    hint.ask()
                  } else setShowTip(true)
                }}
              >
                {showTip ? 'Show a move' : 'Tip'}
              </Button>
              <Button variant="secondary" disabled={game.moves.length === 0} onClick={onRestart}>
                Start over
              </Button>
            </>
          )}
        </div>
      </section>
      <Panel title="Moves">
        <div className="mt-3">
          <MoveList
            game={game}
            onSelect={(ply) => {
              setGame(goTo(game, ply))
            }}
          />
        </div>
        {canPlay && (
          <div className="mt-4">
            <MoveField onSubmit={move} />
          </div>
        )}
      </Panel>
    </BoardLayout>
  )
}
