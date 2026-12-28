import { useState } from 'react'
import { db, type SavedGame } from '@/data/db'
import { newId } from '@/data/sessions'
import { parsePgn, splitPgn, type ParsedGame, type PgnImport } from '@/domain/pgn'
import { Button } from '@/ui/Button'
import { Modal } from '@/ui/Modal'

const MAX_FILE_SIZE = 5_000_000
const MAX_GAMES = 500

/** Player names found in the import, most frequent first. */
function playerNames(games: ParsedGame[]): string[] {
  const counts = new Map<string, number>()
  for (const { details } of games) {
    for (const name of new Set([details.white, details.black])) {
      if (name !== 'White' && name !== 'Black') counts.set(name, (counts.get(name) ?? 0) + 1)
    }
  }
  return [...counts].sort((a, b) => b[1] - a[1]).map(([name]) => name)
}

/** `player` is "side:w", "side:b", "name:<player>" or "none". */
function colorOfPlayer({ details }: ParsedGame, player: string): SavedGame['playerColor'] {
  if (player === 'side:w' || player === `name:${details.white}`) return 'w'
  if (player === 'side:b' || player === `name:${details.black}`) return 'b'
  return null
}

export function ImportDialog({
  onClose,
  onImported,
}: {
  onClose: () => void
  onImported: (ids: string[]) => void
}) {
  const [text, setText] = useState('')
  const [parsed, setParsed] = useState<PgnImport | null>(null)
  const [player, setPlayer] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const read = (pgn: string) => {
    if (!pgn.trim()) {
      setError('Choose a file or paste a PGN first.')
      return
    }
    // Counted first, because reading thousands of games would freeze the page.
    if (splitPgn(pgn).length > MAX_GAMES) {
      setError(`You can import up to ${String(MAX_GAMES)} games at a time.`)
      return
    }
    const result = parsePgn(pgn)
    if (result.games.length === 0) {
      setError(result.errors[0]?.message ?? 'No games were found.')
      return
    }
    setError(null)
    setParsed(result)
  }

  const save = async () => {
    if (!parsed || saving) return
    setSaving(true)
    const now = Date.now()
    const rows = parsed.games.map((entry, index): SavedGame => ({
      ...entry.details,
      id: newId(),
      startFen: entry.game.startFen,
      sans: entry.game.moves.map(({ san }) => san),
      playerColor: colorOfPlayer(entry, player),
      source: 'import',
      assisted: false,
      // Keeps the order of the file, since the list shows the newest first.
      createdAt: now - index,
    }))
    try {
      await db.games.bulkAdd(rows)
      onImported(rows.map(({ id }) => id))
    } catch {
      setError('The games couldn’t be saved. Your browser may be blocking storage.')
      setSaving(false)
    }
  }

  const count = parsed?.games.length ?? 0
  return (
    <Modal title="Import games" onClose={onClose}>
      {!parsed ? (
        <form
          className="mt-4 flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            read(text)
          }}
        >
          <label className="text-sm font-medium">
            PGN file
            <input
              type="file"
              accept=".pgn,.txt,application/x-chess-pgn,text/plain"
              className="mt-2 block w-full text-sm font-normal file:mr-3 file:min-h-11 file:rounded-lg file:border file:border-solid file:border-line file:bg-surface file:px-4 file:font-semibold file:text-ink"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (!file) return
                // So the same file can be chosen again.
                event.target.value = ''
                if (file.size > MAX_FILE_SIZE) {
                  setError('That file is over 5 MB. Split it into smaller files.')
                  return
                }
                file.text().then(read, () => {
                  setError('That file couldn’t be read.')
                })
              }}
            />
          </label>
          <label className="text-sm font-medium">
            Or paste a PGN
            <textarea
              rows={7}
              value={text}
              onChange={(event) => {
                setText(event.target.value)
                setError(null)
              }}
              className="mt-2 w-full rounded-lg border border-line bg-surface p-3 font-mono text-sm font-normal"
            />
          </label>
          <p role="alert" className="text-sm text-blunder empty:hidden">
            {error}
          </p>
          <Button type="submit" className="self-start">
            Read PGN
          </Button>
        </form>
      ) : (
        <form
          className="mt-4 flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            void save()
          }}
        >
          <p className="text-sm">
            {count === 1 ? 'Found 1 game.' : `Found ${String(count)} games.`}
          </p>
          {parsed.errors.length > 0 && (
            <div className="rounded-lg bg-clock-soft p-3 text-sm">
              <p>
                {parsed.errors.length === 1
                  ? '1 game can’t be read and will be skipped:'
                  : `${String(parsed.errors.length)} games can’t be read and will be skipped:`}
              </p>
              <ul className="mt-1">
                {parsed.errors.slice(0, 5).map(({ index, message }) => (
                  <li key={index}>
                    Game {index + 1}: {message}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <label className="text-sm font-medium">
            Which player are you?
            <select
              required
              value={player}
              onChange={(event) => {
                setPlayer(event.target.value)
              }}
              className="mt-2 block min-h-11 w-full rounded-lg border border-line bg-surface px-3 font-normal"
            >
              <option value="" disabled>
                Choose a player
              </option>
              {playerNames(parsed.games).map((name) => (
                <option key={name} value={`name:${name}`}>
                  {name}
                </option>
              ))}
              <option value="side:w">White in every game</option>
              <option value="side:b">Black in every game</option>
              <option value="none">Neither, I’m just studying</option>
            </select>
          </label>
          <p className="text-sm text-muted">
            Your mistakes are tracked from the side you played. You can change this for each game
            later.
          </p>
          <p role="alert" className="text-sm text-blunder empty:hidden">
            {error}
          </p>
          <Button type="submit" className="self-start" disabled={saving}>
            {count === 1 ? 'Import game' : `Import ${String(count)} games`}
          </Button>
        </form>
      )}
    </Modal>
  )
}
