import Dexie, { type EntityTable, type Transaction } from 'dexie'
import type { Color } from 'chess.js'
import { gameFromSans } from '@/domain/game'
import type { GameDetails } from '@/domain/pgn'
import type { WeeklyPlan } from '@/domain/plan'
import type { Puzzle } from '@/domain/puzzles'
import { reviewGame, type PositionEval, type ReviewedMove } from '@/domain/review'
import type { Attempt, Card } from '@/domain/training'

export interface SavedGame extends GameDetails {
  id: string
  startFen: string
  sans: string[]
  /** The side the user played, or null when neither is theirs. */
  playerColor: Color | null
  source: 'play' | 'analysis' | 'import'
  /** True when engine hints were used. */
  assisted: boolean
  /** Rating of the engine level, for full games played without hints or take-backs. */
  ratedAgainst?: number | null
  createdAt: number
}

export interface SavedReview {
  gameId: string
  depth: number
  createdAt: number
  evals: PositionEval[]
  moves: ReviewedMove[]
  /** True once the game has been searched for puzzles. */
  puzzlesBuilt?: boolean
}

export type SavedPuzzle = Puzzle & { gameId: string }
export type SavedAttempt = Attempt & { id: number }

export const db = new Dexie('chessai-coach') as Dexie & {
  games: EntityTable<SavedGame, 'id'>
  reviews: EntityTable<SavedReview, 'gameId'>
  puzzles: EntityTable<SavedPuzzle, 'id'>
  attempts: EntityTable<SavedAttempt, 'id'>
  cards: EntityTable<Card, 'id'>
  plans: EntityTable<WeeklyPlan, 'week'>
}

/** Works out the coach's findings again from stored evaluations, after they gain new fields. */
async function rebuildReviews(tx: Transaction) {
  const games = new Map(
    (await tx.table<SavedGame>('games').toArray()).map((game) => [game.id, game]),
  )
  await tx
    .table<SavedReview>('reviews')
    .toCollection()
    .modify((review) => {
      const game = games.get(review.gameId)
      if (!game) return
      try {
        review.moves = reviewGame(gameFromSans(game.startFen, game.sans), review.evals)
      } catch {
        // One damaged review mustn't stop the database from opening. It stays as it was.
      }
    })
}

db.version(1).stores({
  games: 'id, createdAt',
  reviews: 'gameId',
})

db.version(2)
  .stores({
    puzzles: 'id, gameId',
    attempts: '++id, createdAt, [kind+itemId]',
    cards: 'id, due',
    plans: 'week',
  })
  .upgrade(rebuildReviews)

// Only-move findings and the basis of each explanation were added to reviews.
db.version(3).stores({}).upgrade(rebuildReviews)

const removeReview = async (id: string) => {
  await db.reviews.delete(id)
  await removePuzzles(id)
}

const removePuzzles = async (id: string) => {
  const puzzles = await db.puzzles.where('gameId').equals(id).primaryKeys()
  await db.puzzles.bulkDelete(puzzles)
  await db.cards.bulkDelete(puzzles.map((puzzle) => `tactics:${puzzle}`))
}

/**
 * Saves a game, or updates it if a take-back changed how it ended. The original date and the side
 * chosen by the user stay. If the moves changed, the old review and its puzzles no longer apply
 * and are removed.
 */
export async function saveGame(game: SavedGame) {
  await db.transaction('rw', db.games, db.reviews, db.puzzles, db.cards, async () => {
    const existing = await db.games.get(game.id)
    if (existing && existing.sans.join() !== game.sans.join()) await removeReview(game.id)
    await db.games.put(
      existing
        ? { ...game, createdAt: existing.createdAt, playerColor: existing.playerColor }
        : game,
    )
  })
}

export async function deleteGame(id: string) {
  await db.transaction('rw', db.games, db.reviews, db.puzzles, db.cards, async () => {
    await db.games.delete(id)
    await removeReview(id)
  })
}

/** Sets which side was the user's. The game's puzzles depend on it, so they are looked for again. */
export async function setPlayerColor(id: string, playerColor: Color | null) {
  await db.transaction('rw', db.games, db.reviews, db.puzzles, db.cards, async () => {
    await db.games.update(id, { playerColor })
    await db.reviews.update(id, { puzzlesBuilt: false })
    await removePuzzles(id)
  })
}
