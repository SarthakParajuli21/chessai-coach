import { z } from 'zod'
import { gameFromSans } from '@/domain/game'
import { isMotif, type Motif } from '@/domain/motifs'
import { todayPgn } from '@/domain/pgn'
import { reviewGame } from '@/domain/review'
import { parseFen } from '@/domain/position'
import { db, type SavedAttempt, type SavedGame, type SavedPuzzle, type SavedReview } from './db'
import { usePreferences } from './preferences'

const APP = 'chessai-coach'

const color = z.enum(['w', 'b'])
/** Milliseconds, up to the last moment a Date can hold. */
const time = z.number().nonnegative().max(8.64e15)
const score = z.union([
  z.object({ kind: z.literal('cp'), cp: z.number() }),
  z.object({ kind: z.literal('mate'), moves: z.number().int().nonnegative(), winner: color }),
])
const gameSchema = z.object({
  id: z.string().min(1),
  white: z.string(),
  black: z.string(),
  result: z.enum(['1-0', '0-1', '1/2-1/2', '*']),
  date: z.string(),
  event: z.string(),
  startFen: z.string(),
  sans: z.array(z.string()),
  playerColor: color.nullable(),
  source: z.enum(['play', 'analysis', 'import']),
  assisted: z.boolean(),
  ratedAgainst: z.number().nullable().default(null),
  createdAt: time,
})
const reviewSchema = z.object({
  gameId: z.string(),
  depth: z.number(),
  createdAt: time,
  evals: z.array(
    z.object({
      score,
      lines: z.array(z.object({ score, depth: z.number(), pv: z.array(z.string()) })),
    }),
  ),
  puzzlesBuilt: z.boolean().default(false),
})
const motifList = z
  .array(z.string())
  .transform((values) => values.filter((value): value is Motif => isMotif(value)))
const puzzleSchema = z.object({
  id: z.string(),
  gameId: z.string(),
  fen: z.string(),
  lead: z.object({ from: z.string(), to: z.string() }).nullable(),
  solution: z.array(z.string()).min(1),
  motifs: motifList,
  rating: z.number().nullable(),
  origin: z
    .object({ gameId: z.string(), ply: z.number(), kind: z.enum(['missed', 'allowed']) })
    .nullable(),
})
const kind = z.enum(['tactics', 'opening', 'endgame'])
const attemptSchema = z.object({
  kind,
  itemId: z.string(),
  motifs: motifList,
  clean: z.boolean(),
  solved: z.boolean(),
  ratingAfter: z.number().nullable(),
  createdAt: time,
})
const cardSchema = z.object({
  id: z.string(),
  kind,
  itemId: z.string(),
  box: z.number().int().nonnegative(),
  due: time,
})
const list = z.array(z.unknown()).default([])
const backupSchema = z.object({
  app: z.literal(APP),
  version: z.literal(1),
  games: list,
  reviews: list,
  puzzles: list,
  attempts: list,
  cards: list,
  repertoire: z.array(z.string()).default([]),
})

export const backupFileName = () => `${APP}-backup-${todayPgn().replaceAll('.', '-')}.json`

/** Everything worth keeping, as text. The weekly plan is left out because it is made from the rest. */
export async function createBackup(): Promise<string> {
  const [games, reviews, puzzles, attempts, cards] = await Promise.all([
    db.games.toArray(),
    db.reviews.toArray(),
    db.puzzles.toArray(),
    db.attempts.toArray(),
    db.cards.toArray(),
  ])
  return JSON.stringify({
    app: APP,
    version: 1,
    createdAt: Date.now(),
    games,
    // The coach's findings are worked out from the evaluations again when they are restored.
    reviews: reviews.map(({ gameId, depth, createdAt, evals, puzzlesBuilt }) => ({
      gameId,
      depth,
      createdAt,
      evals,
      puzzlesBuilt,
    })),
    puzzles,
    attempts,
    cards,
    repertoire: usePreferences.getState().repertoire,
  })
}

export interface Restored {
  games: number
  reviews: number
  attempts: number
  /** Entries that were damaged and left out. */
  skipped: number
}

/**
 * Adds what a backup holds to what is already here. Nothing is deleted or replaced: where both have
 * the same item, the one in this browser stays. Everything is checked first, since a file can be
 * damaged or come from anywhere.
 */
export async function restoreBackup(text: string): Promise<Restored> {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('This file isn’t a backup, or it is damaged.')
  }
  const parsed = backupSchema.safeParse(raw)
  if (!parsed.success) throw new Error('This isn’t a ChessAI Coach backup.')
  const backup = parsed.data

  let skipped = 0
  function check<T, R>(values: unknown[], schema: z.ZodType<T>, build: (value: T) => R): R[] {
    return values.flatMap((value) => {
      try {
        return [build(schema.parse(value))]
      } catch {
        skipped += 1
        return []
      }
    })
  }

  const games = check(backup.games, gameSchema, (game): SavedGame => {
    if (!parseFen(game.startFen).ok) throw new Error('Bad position')
    gameFromSans(game.startFen, game.sans)
    return game
  })

  return db
    .transaction('rw', [db.games, db.reviews, db.puzzles, db.attempts, db.cards], async () => {
      const existing = new Map((await db.games.toArray()).map((game) => [game.id, game]))
      const newGames = games.filter(({ id }) => !existing.has(id))
      const restored = new Map(games.map((game) => [game.id, game]))
      /** Whether the game here matches the restored one in the way that matters to the caller. */
      const matches = (id: string, same: (here: SavedGame, there: SavedGame) => boolean) => {
        const there = restored.get(id)
        return there !== undefined && same(existing.get(id) ?? there, there)
      }

      const reviewed = new Set(await db.reviews.toCollection().primaryKeys())
      const reviews = check(backup.reviews, reviewSchema, (review): SavedReview => {
        const game = restored.get(review.gameId)
        if (!game) throw new Error('No game')
        const moves = reviewGame(gameFromSans(game.startFen, game.sans), review.evals)
        // Puzzles depend on which side was the user's. If that has changed, look for them again.
        const sameSide = matches(game.id, (a, b) => a.playerColor === b.playerColor)
        return { ...review, moves, puzzlesBuilt: review.puzzlesBuilt && sameSide }
      }).filter(
        ({ gameId }) =>
          !reviewed.has(gameId) && matches(gameId, (a, b) => a.sans.join() === b.sans.join()),
      )

      const searched = new Set(
        reviews.filter(({ puzzlesBuilt }) => puzzlesBuilt).map(({ gameId }) => gameId),
      )
      const puzzles = check(backup.puzzles, puzzleSchema, (puzzle): SavedPuzzle => {
        if (!parseFen(puzzle.fen).ok) throw new Error('Bad position')
        gameFromSans(puzzle.fen, puzzle.solution)
        return puzzle
      }).filter(({ gameId }) => searched.has(gameId))

      const attemptKey = (attempt: Pick<SavedAttempt, 'kind' | 'itemId' | 'createdAt'>) =>
        `${attempt.kind} ${attempt.itemId} ${String(attempt.createdAt)}`
      const attemptsHere = await db.attempts.toArray()
      const attemptKeys = new Set(attemptsHere.map(attemptKey))
      const attempts = check(backup.attempts, attemptSchema, (attempt) => attempt).filter(
        (attempt) => {
          const key = attemptKey(attempt)
          if (attemptKeys.has(key)) return false
          attemptKeys.add(key)
          return true
        },
      )

      // Once an item has been practiced here, this browser knows best when it is due again.
      const practiced = new Set(attemptsHere.map(({ kind, itemId }) => `${kind}:${itemId}`))
      await db.puzzles.bulkPut(puzzles)
      const ownPuzzles = new Set(await db.puzzles.toCollection().primaryKeys())
      const cards = check(backup.cards, cardSchema, (card) => card).filter(
        ({ id, kind, itemId }) =>
          !practiced.has(id) &&
          // Only puzzles from the user's games have a colon in their id. Library puzzles always exist.
          (kind !== 'tactics' || !itemId.includes(':') || ownPuzzles.has(itemId)),
      )

      await db.games.bulkPut(newGames)
      await db.reviews.bulkPut(reviews)
      await db.attempts.bulkAdd(attempts)
      await db.cards.bulkPut(cards)
      return {
        games: newGames.length,
        reviews: reviews.length,
        attempts: attempts.length,
        skipped,
      }
    })
    .then((restored) => {
      const { repertoire, setInRepertoire } = usePreferences.getState()
      for (const id of backup.repertoire) if (!repertoire.includes(id)) setInRepertoire(id, true)
      return restored
    })
}
