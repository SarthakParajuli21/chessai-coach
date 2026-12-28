import { useLiveQuery } from 'dexie-react-hooks'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { db, deleteGame, type SavedGame } from '@/data/db'
import { gameFromSans } from '@/domain/game'
import { toPgn } from '@/domain/pgn'
import { colorName } from '@/domain/position'
import { summarize } from '@/domain/review'
import { Button, ButtonLink } from '@/ui/Button'
import { downloadText } from '@/ui/files'
import { Modal } from '@/ui/Modal'
import { Page } from '@/ui/Page'
import { Panel } from '@/ui/Panel'
import { ImportDialog } from './ImportDialog'

interface Row {
  game: SavedGame
  reviewed: boolean
  accuracy: number | null
}

async function loadRows(): Promise<Row[]> {
  const [games, reviews] = await Promise.all([
    db.games.orderBy('createdAt').reverse().toArray(),
    db.reviews.toArray(),
  ])
  const byGame = new Map(reviews.map((review) => [review.gameId, review]))
  return games.map((game) => {
    const review = byGame.get(game.id)
    return {
      game,
      reviewed: Boolean(review),
      accuracy:
        review && game.playerColor ? summarize(review.moves, game.playerColor).accuracy : null,
    }
  })
}

const formatDate = (date: string) => {
  const [year, month, day] = date.split('.').map(Number)
  if (!year) return 'Unknown date'
  if (!month || !day) return String(year)
  return new Date(year, month - 1, day).toLocaleDateString(undefined, { dateStyle: 'medium' })
}

export function GamesPage() {
  const rows = useLiveQuery(() => loadRows().catch(() => null))
  const navigate = useNavigate()
  const [importing, setImporting] = useState(false)
  const [deleting, setDeleting] = useState<SavedGame | null>(null)
  const [imported, setImported] = useState(0)

  const exportAll = () => {
    if (!rows) return
    const pgn = rows.map(({ game }) => toPgn(gameFromSans(game.startFen, game.sans), game))
    downloadText('chessai-coach-games.pgn', pgn.join('\n'))
  }

  return (
    <Page title="Games" intro="Games you’ve played or imported. Open one to review it.">
      <div className="mb-6 flex flex-wrap gap-3">
        <Button
          onClick={() => {
            setImporting(true)
          }}
        >
          Import a PGN
        </Button>
        {rows && rows.length > 0 && (
          <Button variant="secondary" onClick={exportAll}>
            Export all as PGN
          </Button>
        )}
      </div>
      <p aria-live="polite" className="mb-4 text-sm empty:hidden">
        {imported > 0 && `Imported ${String(imported)} games.`}
      </p>

      {rows === null && (
        <p role="alert" className="text-sm text-blunder">
          Your saved games couldn’t be opened. Your browser may be blocking storage.
        </p>
      )}
      {rows?.length === 0 && (
        <Panel title="No games yet" className="max-w-2xl">
          <p className="mt-2 mb-5 text-sm text-muted">
            Finished games are saved here. You can also import games as PGN from most chess sites.
          </p>
          <ButtonLink to="/play" variant="secondary">
            Play a game
          </ButtonLink>
        </Panel>
      )}
      {rows && rows.length > 0 && (
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
          {rows.map(({ game, reviewed, accuracy }) => (
            <li key={game.id} className="flex items-center gap-2 pr-2">
              <Link
                to={`/games/${game.id}`}
                className="group flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-6 gap-y-1 rounded-lg p-4 sm:px-6"
              >
                <span className="min-w-0">
                  <span className="block font-medium group-hover:text-accent">
                    {game.white} – {game.black}{' '}
                    <span className="ml-1 text-muted tabular-nums">{game.result}</span>
                  </span>
                  <span className="mt-0.5 block text-sm text-muted">
                    {[
                      formatDate(game.date),
                      `${String(Math.ceil(game.sans.length / 2))} moves`,
                      game.playerColor && `you played ${colorName(game.playerColor)}`,
                      game.assisted && game.source === 'play' && 'assisted',
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </span>
                </span>
                <span className="text-sm text-muted">
                  {accuracy !== null
                    ? `${accuracy.toFixed(0)}% accuracy`
                    : reviewed
                      ? 'Reviewed'
                      : 'Not reviewed'}
                </span>
              </Link>
              <button
                type="button"
                aria-label={`Delete ${game.white} – ${game.black}`}
                onClick={() => {
                  setDeleting(game)
                }}
                className="grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:text-blunder"
              >
                <Trash2 aria-hidden size={18} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {importing && (
        <ImportDialog
          onClose={() => {
            setImporting(false)
          }}
          onImported={(ids) => {
            setImporting(false)
            if (ids.length === 1 && ids[0]) void navigate(`/games/${ids[0]}`)
            else setImported(ids.length)
          }}
        />
      )}
      {deleting && (
        <Modal
          title="Delete this game?"
          onClose={() => {
            setDeleting(null)
          }}
        >
          <p className="mt-3 text-sm leading-relaxed text-muted">
            {deleting.white} – {deleting.black} and its review will be deleted. You can’t undo this.
          </p>
          <div className="mt-5 flex gap-3">
            <Button
              onClick={() => {
                void deleteGame(deleting.id)
                setDeleting(null)
              }}
            >
              Delete game
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setDeleting(null)
              }}
            >
              Keep it
            </Button>
          </div>
        </Modal>
      )}
    </Page>
  )
}
