import { gameFromSans } from '@/domain/game'
import { openingOf, type OpeningNames } from '@/domain/openings'
import { findWeaknesses, summarize, type Weakness } from '@/domain/review'
import { average, type OwnReview } from '@/domain/stats'
import { db, type SavedGame, type SavedReview } from './db'

export interface Progress {
  gamesReviewed: number
  accuracy: number | null
  blundersPerGame: number | null
  /** Puzzles solved first time, without hints. Each counts once. */
  puzzlesSolved: number
  weaknesses: Weakness[]
}

/** The PGN date when it is complete, otherwise when the game was saved. */
function playedAt({ date, createdAt }: SavedGame) {
  const [year, month, day] = date.split('.').map(Number)
  const saved = new Date(createdAt)
  if (!year || !month || !day) return createdAt
  const played = new Date(year, month - 1, day)
  // Games from the same day keep the order they were saved in.
  return played.toDateString() === saved.toDateString() ? createdAt : played.getTime()
}

/**
 * Reviewed games in which the user's side is known. Games against the engine with hints are left
 * out, because some of those moves weren't the user's own.
 */
export function ownReviews(
  games: SavedGame[],
  reviews: SavedReview[],
  names?: OpeningNames,
): OwnReview[] {
  const byId = new Map(games.map((game) => [game.id, game]))
  return reviews.flatMap(({ gameId, moves }) => {
    const game = byId.get(gameId)
    if (!game?.playerColor || (game.source === 'play' && game.assisted)) return []
    const played = gameFromSans(game.startFen, game.sans).moves
    return [
      {
        gameId,
        playerColor: game.playerColor,
        opponent: game.playerColor === 'w' ? game.black : game.white,
        playedAt: playedAt(game),
        result: game.result,
        opening: names ? openingOf(played, names) : null,
        fens: [game.startFen, ...played.map(({ fen }) => fen)],
        moves,
      },
    ]
  })
}

/** Totals for the dashboard. */
export async function loadProgress(): Promise<Progress> {
  const [games, reviews, attempts] = await Promise.all([
    db.games.toArray(),
    db.reviews.toArray(),
    db.attempts.toArray(),
  ])
  const own = ownReviews(games, reviews)
  const summaries = own.map(({ moves, playerColor }) => summarize(moves, playerColor))
  const solved = attempts.filter(({ kind, clean }) => kind === 'tactics' && clean)
  return {
    gamesReviewed: own.length,
    accuracy: average(summaries.flatMap(({ accuracy }) => accuracy ?? [])),
    blundersPerGame: average(summaries.map(({ counts }) => counts.blunder)),
    puzzlesSolved: new Set(solved.map(({ itemId }) => itemId)).size,
    weaknesses: findWeaknesses(own),
  }
}
