import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db } from '@/data/db'
import { loadRepertoire } from '@/data/training'
import { gameFromSans, type GameMove } from '@/domain/game'
import type { Repertoire } from '@/domain/openings'

/** Moves by both sides. Nothing here looks further into a game. */
const OPENING_LENGTH = 40

export function useRepertoire() {
  const [repertoire, setRepertoire] = useState<Repertoire[] | null>(null)
  useEffect(() => {
    void loadRepertoire().then(setRepertoire)
  }, [])
  return repertoire
}

export interface OwnGame {
  id: string
  color: 'w' | 'b'
  opponent: string
  result: string
  createdAt: number
  startFen: string
  sans: string[]
  moves: GameMove[]
  /** Position before each move, then the final one. */
  fens: string[]
}

/** The user's own games, newest first, without games in which the engine helped. */
export function useOwnGames(): OwnGame[] | undefined {
  return useLiveQuery(async () => {
    const games = await db.games.orderBy('createdAt').reverse().toArray()
    return games.flatMap((game) => {
      const { id, playerColor, result, createdAt, startFen, sans } = game
      if (!playerColor || (game.source === 'play' && game.assisted)) return []
      const { moves } = gameFromSans(startFen, sans.slice(0, OPENING_LENGTH))
      return [
        {
          id,
          color: playerColor,
          opponent: playerColor === 'w' ? game.black : game.white,
          result,
          createdAt,
          startFen,
          sans,
          moves,
          fens: [startFen, ...moves.map(({ fen }) => fen)],
        },
      ]
    })
  })
}

export interface LineProgress {
  /** Done without help at least once. */
  known: Set<string>
  tried: Set<string>
  due: Set<string>
}

/** Where the user stands with each opening line and endgame, by id. */
export function useLineProgress(): LineProgress | undefined {
  return useLiveQuery(async () => {
    // Without storage the exercises still work. Each says so when it can't save a result.
    const [attempts, cards] = await Promise.all([db.attempts.toArray(), db.cards.toArray()]).catch(
      () => [[], []],
    )
    const now = Date.now()
    const lines = attempts.filter(({ kind }) => kind !== 'tactics')
    return {
      known: new Set(lines.filter(({ clean }) => clean).map(({ itemId }) => itemId)),
      tried: new Set(lines.map(({ itemId }) => itemId)),
      due: new Set(
        cards.filter(({ kind, due }) => kind !== 'tactics' && due <= now).map((c) => c.itemId),
      ),
    }
  })
}

export function describeProgress(id: string, { known, tried, due }: LineProgress) {
  if (due.has(id)) return 'Due for practice'
  if (known.has(id)) return 'Known'
  return tried.has(id) ? 'Tried, not yet known' : 'New'
}
