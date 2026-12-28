import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAnalysisSession } from '@/data/sessions'
import { loadOpeningNames, loadOpeningTree } from '@/data/training'
import { fenAt, gameFromSans, goTo, moveLabel, newGame, playMove, type Game } from '@/domain/game'
import {
  continuations,
  lineMoves,
  openingOf,
  ownMoves,
  positionKey,
  type OpeningNames,
  type OpeningTree,
} from '@/domain/openings'
import { colorName, opposite, START_FEN, turnOf } from '@/domain/position'
import { BoardLayout } from '@/ui/BoardLayout'
import { Button } from '@/ui/Button'
import { Choice } from '@/ui/Choice'
import { MoveInput } from '@/ui/MoveInput'
import { MoveList } from '@/ui/MoveList'
import { Navigation } from '@/ui/Navigation'
import { Page } from '@/ui/Page'
import { Panel } from '@/ui/Panel'
import { PlayableBoard } from '@/ui/PlayableBoard'
import { useOwnGames, useRepertoire } from './useTrainingData'

export function ExplorerPage() {
  const [book, setBook] = useState<{ names: OpeningNames; tree: OpeningTree } | null>(null)
  useEffect(() => {
    void Promise.all([loadOpeningNames(), loadOpeningTree()]).then(([names, tree]) => {
      setBook({ names, tree })
    })
  }, [])
  const navigate = useNavigate()
  const openInAnalysis = useAnalysisSession((state) => state.openGame)
  const repertoire = useRepertoire()
  const games = useOwnGames()
  const [game, setGame] = useState<Game>(newGame)
  const [orientation, setOrientation] = useState<'w' | 'b'>('w')
  const [color, setColor] = useState<'w' | 'b'>('w')

  const fen = fenAt(game)
  const next = useMemo(() => (book ? continuations(fen, book.names, book.tree) : []), [book, fen])
  const own = useMemo(
    () =>
      ownMoves(
        fen,
        (games ?? []).filter((candidate) => candidate.color === color),
      ),
    [fen, games, color],
  )
  const name = book ? openingOf(game.moves.slice(0, game.ply), book.names) : null
  const lessons = useMemo(() => {
    const key = positionKey(fen)
    if (game.ply === 0) return []
    return (repertoire ?? []).filter(({ lines }) =>
      lines.some((line) =>
        gameFromSans(START_FEN, lineMoves(line.moves)).moves.some(
          (move) => positionKey(move.fen) === key,
        ),
      ),
    )
  }, [repertoire, fen, game.ply])

  const move = (input: Parameters<typeof playMove>[1]) => {
    const played = playMove(game, input)
    if (played) setGame(played)
    return played !== null
  }
  const label = moveLabel(START_FEN, game.ply)
  const moveButton = (san: string) => (
    <button
      type="button"
      onClick={() => {
        move(san)
      }}
      className="min-h-8 font-semibold text-accent underline underline-offset-4"
    >
      {label} {san}
    </button>
  )

  return (
    <Page
      title="Opening explorer"
      intro="Play moves on the board or pick them from the list to see what each opening is called."
    >
      <BoardLayout
        board={
          <>
            <PlayableBoard
              fen={fen}
              orientation={orientation}
              movable="both"
              onMove={move}
              lastMove={game.moves[game.ply - 1]}
            />
            <Navigation
              ply={game.ply}
              total={game.moves.length}
              onGoTo={(ply) => {
                setGame((current) => goTo(current, ply))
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
        <Panel title="Named moves">
          <p aria-live="polite" className="mt-2 font-medium">
            {game.ply === 0 ? 'Starting position' : (name ?? 'No name for this position')}
          </p>
          {lessons.length > 0 && (
            <p className="mt-2 text-sm">
              Practice:{' '}
              {lessons.map(({ id, title }, index) => (
                <span key={id}>
                  {index > 0 && ', '}
                  <Link
                    to={`/training/openings/${id}`}
                    className="font-medium text-accent underline underline-offset-4"
                  >
                    {title}
                  </Link>
                </span>
              ))}
            </p>
          )}
          {book && next.length === 0 ? (
            <p className="mt-3 text-sm leading-relaxed text-muted">
              No named opening continues from here. That says nothing about how good the position
              is.
            </p>
          ) : (
            <>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                With the number of named variations each move leads to. This isn’t how often it is
                played, or how good it is.
              </p>
              <ul
                aria-label="Named moves"
                tabIndex={0}
                className="mt-2 max-h-80 divide-y divide-line overflow-y-auto"
              >
                {next.map(({ san, name: reached, variations }) => (
                  <li key={san} className="flex items-baseline gap-3 py-1.5 text-sm">
                    <span className="w-24 shrink-0">{moveButton(san)}</span>
                    <span className="min-w-0 flex-1 text-muted">{reached}</span>
                    <span className="shrink-0 pr-2 tabular-nums">{variations}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Panel>

        <Panel title="In your games">
          <div className="mt-3">
            <Choice
              legend="Games you played as"
              name="explorer-color"
              value={color}
              onChange={setColor}
              columns={2}
              options={[
                { value: 'w', label: 'White' },
                { value: 'b', label: 'Black' },
              ]}
            />
          </div>
          {own.length === 0 ? (
            <p className="mt-3 text-sm leading-relaxed text-muted">
              None of your saved games as {colorName(color)} reached this position.
            </p>
          ) : (
            <table className="mt-3 w-full text-sm">
              <caption className="sr-only">
                Moves played by {colorName(turnOf(fen))} here in your games
              </caption>
              <thead>
                <tr className="border-b border-line">
                  <th scope="col" className="py-2 text-left font-medium">
                    {turnOf(fen) === color ? 'You played' : 'They played'}
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    Games
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    Your score
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {own.map(({ san, games: count, score }) => (
                  <tr key={san}>
                    <th scope="row" className="py-1.5 text-left font-normal">
                      {moveButton(san)}
                    </th>
                    <td className="py-1.5 text-right tabular-nums">{count}</td>
                    <td className="py-1.5 text-right tabular-nums">
                      {score === null ? '–' : `${String(Math.round(score * 100))}%`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>

        <Panel title="Moves">
          <div className="mt-3">
            <MoveList
              game={game}
              onSelect={(ply) => {
                setGame(goTo(game, ply))
              }}
            />
          </div>
          <div className="mt-4">
            <MoveInput onSubmit={move} />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              disabled={game.moves.length === 0}
              onClick={() => {
                setGame(newGame())
              }}
            >
              Start over
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                openInAnalysis(game)
                void navigate('/analysis')
              }}
            >
              Open in analysis
            </Button>
          </div>
        </Panel>
      </BoardLayout>
    </Page>
  )
}
