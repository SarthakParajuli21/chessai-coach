import { Flag, Lightbulb, Plus, Redo2, Undo2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { saveGame } from '@/data/db'
import { usePlaySession, type PlaySetup } from '@/data/sessions'
import { describeEnding } from '@/domain/endings'
import {
  fenAt,
  goTo,
  moveNumber,
  playMove,
  statusOf,
  type Game,
  type MoveInput,
} from '@/domain/game'
import { resultOf, todayPgn } from '@/domain/pgn'
import { colorName, opposite, START_FEN, turnOf } from '@/domain/position'
import { levelById } from '@/engine/levels'
import { useEngine } from '@/engine/useEngine'
import { BoardLayout } from '@/ui/BoardLayout'
import { Button, ButtonLink } from '@/ui/Button'
import { IconButton } from '@/ui/IconButton'
import { Modal } from '@/ui/Modal'
import { MoveInput as MoveField } from '@/ui/MoveInput'
import { MoveList } from '@/ui/MoveList'
import { Navigation } from '@/ui/Navigation'
import { Page } from '@/ui/Page'
import { Panel } from '@/ui/Panel'
import { PlayableBoard } from '@/ui/PlayableBoard'
import { SetupForm } from './SetupForm'
import { useHint } from './useHint'
import { useOpponent } from './useOpponent'

export function PlayPage() {
  const session = usePlaySession()
  const { setup, start } = session
  const [settingUp, setSettingUp] = useState(false)

  const begin = (next: PlaySetup, startFen: string) => {
    start(next, startFen)
    setSettingUp(false)
  }

  return (
    <Page title="Play">
      {setup ? (
        <PlayGame
          key={session.gameId}
          setup={setup}
          onNewGame={() => {
            setSettingUp(true)
          }}
        />
      ) : (
        <Panel title="New game" className="max-w-xl">
          <SetupForm initial={null} onStart={begin} />
        </Panel>
      )}
      {settingUp && (
        <Modal
          title="New game"
          onClose={() => {
            setSettingUp(false)
          }}
        >
          <p className="mt-2 text-sm text-muted">
            Starting a new game replaces the one on the board.
          </p>
          <SetupForm initial={setup} onStart={begin} />
        </Modal>
      )}
    </Page>
  )
}

/** The nearest earlier or later point where it is the player's turn, or null. */
function playerTurn(game: Game, direction: 1 | -1, setup: PlaySetup): number | null {
  for (let ply = game.ply + direction; ply >= 0 && ply <= game.moves.length; ply += direction) {
    const atEnd = direction === 1 && ply === game.moves.length
    if (
      atEnd ||
      setup.opponent === 'human' ||
      moveNumber(game.startFen, ply).color === setup.playerColor
    ) {
      return ply
    }
  }
  return null
}

function PlayGame({ setup, onNewGame }: { setup: PlaySetup; onNewGame: () => void }) {
  const {
    game,
    setGame,
    resigned,
    resign,
    assisted,
    markAssisted,
    tookBack,
    gameId,
    savedAs,
    markSaved,
  } = usePlaySession()
  const againstEngine = setup.opponent === 'engine'
  const [orientation, setOrientation] = useState(againstEngine ? setup.playerColor : 'w')
  const [saveFailed, setSaveFailed] = useState(false)

  const engine = useEngine()
  const level = levelById(setup.levelId)
  const fen = fenAt(game)
  const turn = turnOf(fen)
  const status = useMemo(() => statusOf(game), [game])
  const finalStatus = useMemo(() => statusOf(goTo(game, game.moves.length)), [game])
  const ending = describeEnding(finalStatus, resigned)
  const atEnd = game.ply === game.moves.length
  const playersTurn = !againstEngine || turn === setup.playerColor

  const thinking = againstEngine && !resigned && !status.over && atEnd && !playersTurn
  const onReply = useCallback(
    (next: Game) => {
      setGame(next)
    },
    [setGame],
  )
  const { error, retry } = useOpponent(engine, thinking, gameId, game, level, onReply)

  const hint = useHint(engine, gameId, game)

  const opponentName = againstEngine ? `Stockfish (${level?.name ?? 'Casual'})` : null
  const finished = ending !== null
  const ratedAgainst =
    againstEngine && !assisted && !tookBack && game.startFen === START_FEN
      ? (level?.rating ?? null)
      : null
  // The moves keep their identity while the player looks back through them.
  const { startFen, moves } = game
  const result = useMemo(
    () =>
      resigned
        ? resigned === 'w'
          ? '0-1'
          : '1-0'
        : resultOf({ startFen, moves, ply: moves.length }),
    [resigned, startFen, moves],
  )
  useEffect(() => {
    if (!finished || moves.length === 0) return
    const sans = moves.map(({ san }) => san)
    const version = JSON.stringify([gameId, sans, result, assisted, ratedAgainst])
    if (version === savedAs) return
    saveGame({
      id: gameId,
      white: opponentName ? (setup.playerColor === 'w' ? 'You' : opponentName) : 'White',
      black: opponentName ? (setup.playerColor === 'b' ? 'You' : opponentName) : 'Black',
      result,
      date: todayPgn(),
      event: 'Practice game',
      startFen,
      sans,
      playerColor: opponentName ? setup.playerColor : null,
      source: 'play',
      assisted,
      ratedAgainst,
      createdAt: Date.now(),
    }).then(
      () => {
        markSaved(version)
        setSaveFailed(false)
      },
      () => {
        setSaveFailed(true)
      },
    )
  }, [
    finished,
    startFen,
    moves,
    result,
    gameId,
    opponentName,
    setup.playerColor,
    assisted,
    ratedAgainst,
    savedAs,
    markSaved,
  ])

  const canPlay = !resigned && !status.over && playersTurn
  const move = (input: MoveInput | string) => {
    const next = canPlay ? playMove(game, input) : null
    if (next) setGame(next)
    return next !== null
  }

  const undoTo = resigned ? null : playerTurn(game, -1, setup)
  const redoTo = resigned ? null : playerTurn(game, 1, setup)
  const lastMove = game.moves[game.ply - 1]
  const message =
    ending && (atEnd || resigned)
      ? ending
      : thinking
        ? 'Stockfish is thinking…'
        : `${againstEngine && playersTurn ? 'Your move' : `${colorName(turn)} to move`}${status.check ? '. Check!' : '.'}`

  return (
    <BoardLayout
      board={
        <>
          <PlayableBoard
            fen={fen}
            orientation={orientation}
            movable={canPlay ? turn : null}
            onMove={move}
            lastMove={lastMove}
            arrows={hint.arrow ? [hint.arrow] : []}
          />
          <Navigation
            ply={game.ply}
            total={game.moves.length}
            onGoTo={(ply) => {
              setGame(goTo(game, ply))
            }}
            onStep={(change) => {
              const { game: current } = usePlaySession.getState()
              setGame(goTo(current, current.ply + change))
            }}
            onFlip={() => {
              setOrientation(opposite(orientation))
            }}
          />
        </>
      }
    >
      <section aria-label="Game status" className="rounded-xl bg-accent-soft p-5">
        <p aria-live="polite" className="text-lg font-semibold tracking-tight">
          {message}
        </p>
        <p className="mt-1 text-sm text-muted">
          {againstEngine
            ? `You are ${colorName(setup.playerColor)} against ${opponentName ?? ''}.`
            : 'Two players on one board.'}
          {assisted && ' Marked as assisted because you used a hint.'}
        </p>
        {finished && game.moves.length > 0 && (
          <div className="mt-4">
            {saveFailed ? (
              <p role="alert" className="text-sm text-blunder">
                This game couldn’t be saved. Your browser may be blocking storage.
              </p>
            ) : (
              <ButtonLink to={`/games/${gameId}`}>Review this game</ButtonLink>
            )}
          </div>
        )}
        {error && (
          <div role="alert" className="mt-4">
            <p className="text-sm text-blunder">{error}</p>
            <Button variant="secondary" className="mt-3" onClick={retry}>
              Try again
            </Button>
          </div>
        )}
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

      <div role="group" aria-label="Game actions" className="flex gap-2">
        <IconButton
          icon={Undo2}
          label="Undo"
          disabled={undoTo === null}
          onClick={() => {
            if (undoTo !== null) setGame(goTo(game, undoTo))
          }}
        />
        <IconButton
          icon={Redo2}
          label="Redo"
          disabled={redoTo === null}
          onClick={() => {
            if (redoTo !== null) setGame(goTo(game, redoTo))
          }}
        />
        {againstEngine && (
          <IconButton
            icon={Lightbulb}
            label="Hint"
            disabled={!canPlay || hint.loading}
            onClick={() => {
              markAssisted()
              hint.ask()
            }}
          />
        )}
        <IconButton
          icon={Flag}
          label="Resign"
          disabled={finished || game.moves.length === 0}
          onClick={() => {
            resign(againstEngine ? setup.playerColor : turn)
          }}
        />
      </div>
      {hint.failed && (
        <p role="alert" className="text-sm text-blunder">
          The engine couldn’t give a hint. Try again.
        </p>
      )}
      <Button variant="secondary" onClick={onNewGame}>
        <Plus aria-hidden size={16} />
        New game
      </Button>
    </BoardLayout>
  )
}
