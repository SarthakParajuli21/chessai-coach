import { Redo2, RotateCcw, Undo2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { saveGame } from '@/data/db'
import { usePreferences } from '@/data/preferences'
import { newId, useAnalysisSession } from '@/data/sessions'
import { describeEnding } from '@/domain/endings'
import { finalScore } from '@/domain/evaluation'
import { fenAt, goTo, newGame, playMove, statusOf, type Game, type MoveInput } from '@/domain/game'
import { resultOf, todayPgn, toPgn, type GameDetails } from '@/domain/pgn'
import { colorName, opposite, turnOf } from '@/domain/position'
import { useAnalysis, useEngine } from '@/engine/useEngine'
import { BoardLayout } from '@/ui/BoardLayout'
import { Button } from '@/ui/Button'
import { CopyButton } from '@/ui/CopyButton'
import { downloadText } from '@/ui/files'
import { EvalBar } from '@/ui/EvalBar'
import { IconButton } from '@/ui/IconButton'
import { MoveInput as MoveField } from '@/ui/MoveInput'
import { MoveList } from '@/ui/MoveList'
import { Navigation } from '@/ui/Navigation'
import { Page } from '@/ui/Page'
import { Panel } from '@/ui/Panel'
import { PlayableBoard } from '@/ui/PlayableBoard'
import { PositionFacts } from '@/features/review/PositionFacts'
import { EnginePanel } from './EnginePanel'
import { LoadDialog } from './LoadDialog'

const detailsOf = (game: Game): GameDetails => ({
  white: 'White',
  black: 'Black',
  event: 'Analysis',
  date: todayPgn(),
  result: resultOf(game),
})

export function AnalysisPage() {
  const { gameId, game, setGame, openGame, depth, lines } = useAnalysisSession()
  const allowed = usePreferences((state) => state.fairPlayAcknowledged)
  const [enabled, setEnabled] = useState(true)
  const [orientation, setOrientation] = useState<'w' | 'b'>('w')
  const [loading, setLoading] = useState(false)
  const [beforeReset, setBeforeReset] = useState<Game | null>(null)
  const [saved, setSaved] = useState<{ game: Game; id: string | null } | null>(null)

  const engine = useEngine()
  const fen = fenAt(game)
  const status = useMemo(() => statusOf(game), [game])
  const position = useMemo(
    () => ({
      gameId,
      startFen: game.startFen,
      moves: game.moves.slice(0, game.ply).map((move) => move.uci),
    }),
    [gameId, game],
  )
  const analysis = useAnalysis(engine, allowed && enabled && !status.over ? position : null, {
    depth,
    lines,
  })
  const best = analysis.update?.lines[0]
  const bestMove = best?.pv[0]
  const score = finalScore(status) ?? best?.score ?? null

  const move = (input: MoveInput | string) => {
    const next = playMove(game, input)
    if (next) {
      setGame(next)
      setBeforeReset(null)
    }
    return next !== null
  }

  const save = async () => {
    const id = newId()
    try {
      await saveGame({
        ...detailsOf(game),
        id,
        startFen: game.startFen,
        sans: game.moves.map(({ san }) => san),
        playerColor: null,
        source: 'analysis',
        assisted: true,
        createdAt: Date.now(),
      })
      setSaved({ game, id })
    } catch {
      setSaved({ game, id: null })
    }
  }
  // Stepping through the game keeps the saved message; changing the moves clears it.
  const savedNow = saved?.game.moves === game.moves ? saved : null

  return (
    <Page title="Analysis">
      <BoardLayout
        board={
          <>
            <div className="flex gap-2 sm:gap-3">
              <EvalBar score={score} orientation={orientation} />
              <div className="min-w-0 flex-1">
                <PlayableBoard
                  fen={fen}
                  orientation={orientation}
                  movable={status.over ? null : 'both'}
                  onMove={move}
                  lastMove={game.moves[game.ply - 1]}
                  arrows={
                    bestMove ? [{ from: bestMove.slice(0, 2), to: bestMove.slice(2, 4) }] : []
                  }
                />
              </div>
            </div>
            <Navigation
              ply={game.ply}
              total={game.moves.length}
              onGoTo={(ply) => {
                setGame(goTo(game, ply))
              }}
              onStep={(change) => {
                const { game: current } = useAnalysisSession.getState()
                setGame(goTo(current, current.ply + change))
              }}
              onFlip={() => {
                setOrientation(opposite(orientation))
              }}
            />
          </>
        }
      >
        <EnginePanel
          fen={fen}
          startFen={game.startFen}
          ply={game.ply}
          analysis={analysis}
          enabled={enabled}
          onToggle={setEnabled}
          ending={describeEnding(status, null)}
          onPlay={move}
        />

        <Panel title="Moves">
          <p className="mt-1 text-sm text-muted">
            {status.over ? describeEnding(status, null) : `${colorName(turnOf(fen))} to move.`}
            {status.check && !status.over && ' Check!'}
          </p>
          <div className="mt-3">
            <MoveList
              game={game}
              onSelect={(ply) => {
                setGame(goTo(game, ply))
              }}
            />
          </div>
          <div className="mt-4">
            <MoveField onSubmit={move} />
          </div>
          <div role="group" aria-label="Edit moves" className="mt-3 flex gap-2">
            <IconButton
              icon={Undo2}
              label="Undo"
              disabled={game.ply === 0}
              onClick={() => {
                setGame(goTo(game, game.ply - 1))
              }}
            />
            <IconButton
              icon={Redo2}
              label="Redo"
              disabled={game.ply === game.moves.length}
              onClick={() => {
                setGame(goTo(game, game.ply + 1))
              }}
            />
            <IconButton
              icon={RotateCcw}
              label="Reset board"
              onClick={() => {
                setBeforeReset(game)
                openGame(newGame())
              }}
            />
          </div>
          {beforeReset && (
            <p className="mt-3 text-sm">
              Board reset.{' '}
              <button
                type="button"
                className="font-semibold text-accent underline underline-offset-4"
                onClick={() => {
                  openGame(beforeReset)
                  setBeforeReset(null)
                }}
              >
                Bring it back
              </button>
            </p>
          )}
        </Panel>

        <Panel title="What to look at">
          <PositionFacts fen={fen} />
        </Panel>

        <Panel title="FEN and PGN">
          <label className="mt-3 block text-sm font-medium">
            FEN of this position
            <input
              readOnly
              value={fen}
              onFocus={(event) => {
                event.target.select()
              }}
              className="mt-2 min-h-11 w-full rounded-lg border border-line bg-sunken px-3 font-mono text-sm font-normal"
            />
          </label>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button
              className="col-span-2"
              variant="secondary"
              onClick={() => {
                setLoading(true)
              }}
            >
              Load FEN or PGN
            </Button>
            <CopyButton label="Copy FEN" text={() => fen} />
            <CopyButton label="Copy PGN" text={() => toPgn(game, detailsOf(game))} />
            <Button
              variant="secondary"
              disabled={game.moves.length === 0}
              onClick={() => {
                downloadText('analysis.pgn', toPgn(game, detailsOf(game)))
              }}
            >
              Download PGN
            </Button>
            <Button
              variant="secondary"
              disabled={game.moves.length === 0 || Boolean(savedNow?.id)}
              onClick={() => void save()}
            >
              Save to games
            </Button>
          </div>
          <p aria-live="polite" className="mt-3 text-sm empty:hidden">
            {savedNow?.id && (
              <>
                Saved.{' '}
                <Link
                  to={`/games/${savedNow.id}`}
                  className="font-semibold text-accent underline underline-offset-4"
                >
                  Open the review
                </Link>
              </>
            )}
            {savedNow &&
              !savedNow.id &&
              'This couldn’t be saved. Your browser may be blocking storage.'}
          </p>
        </Panel>
      </BoardLayout>
      {loading && (
        <LoadDialog
          onClose={() => {
            setLoading(false)
          }}
          onLoad={(loaded) => {
            openGame(loaded)
            setBeforeReset(null)
            setLoading(false)
          }}
        />
      )}
    </Page>
  )
}
