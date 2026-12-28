import { gameFromSans } from '@/domain/game'
import type { Motif } from '@/domain/motifs'
import { lineId, type OpeningNames, type OpeningTree, type Repertoire } from '@/domain/openings'
import { makePlan, weakestMotif, type WeeklyPlan } from '@/domain/plan'
import {
  difficulties,
  extendSolution,
  pickRow,
  puzzleCandidates,
  puzzleFromRow,
  type Difficulty,
  type LibraryRow,
  type Puzzle,
} from '@/domain/puzzles'
import { findWeaknesses } from '@/domain/review'
import { openingRecords } from '@/domain/stats'
import {
  nextCard,
  nextRating,
  STARTING_RATING,
  weekStart,
  type Attempt,
  type TrainingKind,
} from '@/domain/training'
import type { EngineClient } from '@/engine/engineClient'
import { db, type SavedAttempt, type SavedGame, type SavedReview } from './db'
import { usePreferences } from './preferences'
import { ownReviews } from './progress'

export interface Outcome {
  kind: TrainingKind
  itemId: string
  motifs: Motif[]
  solved: boolean
  hinted: boolean
  mistaken: boolean
  /** The puzzle's rating, or null when the attempt shouldn't affect the user's. */
  puzzleRating: number | null
}

async function currentRating() {
  const rated = (await db.attempts.orderBy('createdAt').toArray()).filter(
    ({ ratingAfter }) => ratingAfter !== null,
  )
  return { rating: rated.at(-1)?.ratingAfter ?? STARTING_RATING, count: rated.length }
}

/** Saves an attempt, and schedules the item to come back if needed. */
export async function recordAttempt(outcome: Outcome, now = Date.now()): Promise<SavedAttempt> {
  const { kind, itemId, motifs, solved, hinted, mistaken, puzzleRating } = outcome
  return db.transaction('rw', db.attempts, db.cards, async () => {
    const before = await db.attempts.where('[kind+itemId]').equals([kind, itemId]).count()
    const clean = solved && !hinted && !mistaken
    let ratingAfter: number | null = null
    // Only the first try counts, because the answer is known after that.
    if (kind === 'tactics' && puzzleRating !== null && before === 0) {
      const { rating, count } = await currentRating()
      ratingAfter = nextRating(
        rating,
        puzzleRating,
        clean ? 1 : solved && !mistaken ? 0.5 : 0,
        count,
      )
    }
    const attempt: Attempt = { kind, itemId, motifs, clean, solved, ratingAfter, createdAt: now }
    const attemptId = await db.attempts.add(attempt)
    const id = `${kind}:${itemId}`
    const card = await db.cards.get(id)
    // Practicing ahead of time is fine, but doesn't push the next repeat further away.
    if (!(card && clean && card.due > now)) {
      const next = nextCard(card, attempt, now)
      if (next) await db.cards.put(next)
      else await db.cards.delete(id)
    }
    return { ...attempt, id: attemptId }
  })
}

/**
 * Notes that an attempt already recorded as a miss was solved in the end. It then counts as practice
 * done, but stays a miss for the rating and for when the puzzle comes back.
 */
export async function markSolved(attemptId: number) {
  await db.attempts.update(attemptId, { solved: true })
}

/** Searches a reviewed game for puzzles and saves them. Returns how many it found. */
export async function buildPuzzles(
  engine: Pick<EngineClient, 'search'>,
  saved: SavedGame,
  review: SavedReview,
  signal: AbortSignal,
): Promise<number> {
  if (!saved.playerColor) return 0
  const game = gameFromSans(saved.startFen, saved.sans)
  const candidates = puzzleCandidates(saved.id, game, review.evals, review.moves, saved.playerColor)
  const puzzles: Puzzle[] = []
  for (const candidate of candidates) {
    puzzles.push(
      await extendSolution(candidate, async (fen) => {
        const { lines } = await engine.search(
          { gameId: saved.id, startFen: fen, moves: [], depth: review.depth, lines: 2 },
          { signal },
        )
        return lines
      }),
    )
  }
  return db.transaction('rw', db.games, db.reviews, db.puzzles, db.cards, async () => {
    // The search takes a while. By now the game may be gone, or the other side may be the user's.
    const current = await db.games.get(saved.id)
    if (current?.playerColor !== saved.playerColor) return 0
    const ids = new Set(puzzles.map(({ id }) => id))
    const stale = (await db.puzzles.where('gameId').equals(saved.id).primaryKeys()).filter(
      (id) => !ids.has(id),
    )
    await db.puzzles.bulkDelete(stale)
    await db.cards.bulkDelete(stale.map((id) => `tactics:${id}`))
    await db.puzzles.bulkPut(puzzles.map((puzzle) => ({ ...puzzle, gameId: saved.id })))
    await db.reviews.update(saved.id, { puzzlesBuilt: true })
    return puzzles.length
  })
}

/** Loaded when training starts, so other pages don't download it. */
const loadLibrary = async () =>
  (await import('@/content/data/puzzles.json')).default as unknown as LibraryRow[]

export type PuzzleSource = 'recommended' | 'games' | 'due' | Motif

export interface NextPuzzle {
  puzzle: Puzzle
  /** Why this one, without giving the answer away. */
  why: string
}

/** Chooses what to solve next. Null when the chosen source has nothing left. */
export async function nextPuzzle(
  source: PuzzleSource,
  difficulty: Difficulty,
  now = Date.now(),
  random: () => number = Math.random,
): Promise<NextPuzzle | null> {
  const [rows, own, games, reviews, attempts, cards] = await Promise.all([
    loadLibrary(),
    db.puzzles.toArray(),
    db.games.toArray(),
    db.reviews.toArray(),
    db.attempts.where('[kind+itemId]').between(['tactics', ''], ['tactics', '\uffff']).toArray(),
    db.cards.where('due').belowOrEqual(now).sortBy('due'),
  ])
  const seen = new Set(attempts.map(({ itemId }) => itemId))
  const fromGame = (puzzle: Puzzle): NextPuzzle => {
    const game = games.find(({ id }) => id === puzzle.origin?.gameId)
    const opponent = game?.playerColor === 'b' ? game.white : game?.black
    const where = opponent ? `your game against ${opponent}` : 'one of your games'
    return {
      puzzle,
      why:
        puzzle.origin?.kind === 'allowed'
          ? `From ${where}. You’re on the other side now: punish the move you played.`
          : `From ${where}. You missed something here.`,
    }
  }

  const findDue = (): NextPuzzle | null => {
    for (const { itemId, kind } of cards) {
      if (kind !== 'tactics') continue
      const mine = own.find(({ id }) => id === itemId)
      if (mine) return { ...fromGame(mine), why: `${fromGame(mine).why} Back for another try.` }
      const row = rows.find(([id]) => id === itemId)
      if (row) return { puzzle: puzzleFromRow(row), why: 'You’ve met this one before.' }
    }
    return null
  }
  const findOwn = (motif: Motif | null) => {
    const unseen = own.filter(
      ({ id, motifs }) => !seen.has(id) && (!motif || motifs.includes(motif)),
    )
    const mine = unseen[Math.floor(random() * unseen.length)]
    return mine ? fromGame(mine) : null
  }
  const findInLibrary = async (motif: Motif | null, why: string): Promise<NextPuzzle | null> => {
    const { rating } = await currentRating()
    const row = pickRow(rows, { motif, rating: rating + difficulties[difficulty], seen }, random())
    return row && { puzzle: puzzleFromRow(row), why }
  }

  if (source === 'due') return findDue()
  if (source === 'games') return findOwn(null)
  if (source !== 'recommended') {
    return findOwn(source) ?? (await findInLibrary(source, 'From the puzzle library.'))
  }
  const first = findDue() ?? findOwn(null)
  if (first) return first
  // Practice the weak spot often, but not every time, or the answer becomes predictable.
  const weak = weakestMotif(findWeaknesses(ownReviews(games, reviews)))
  const focused = weak && random() < 0.6 ? weak : null
  return (
    (focused && (await findInLibrary(focused, 'Chosen for your weak spots.'))) ??
    findInLibrary(null, 'Chosen for your level.')
  )
}

export const loadRepertoire = async () =>
  (await import('@/content/data/repertoire.json')).default as Repertoire[]

export const loadOpeningNames = async () =>
  (await import('@/content/data/openings.json')).default as unknown as OpeningNames

export const loadOpeningTree = async () =>
  (await import('@/content/data/openingTree.json')).default as OpeningTree

/** This week's plan. Made once a week, and remade when the first reviewed game arrives. */
export async function ensurePlan(now = Date.now(), renew = false): Promise<WeeklyPlan> {
  const week = weekStart(now)
  const [names, repertoire, games, reviews, existing] = await Promise.all([
    loadOpeningNames(),
    loadRepertoire(),
    db.games.toArray(),
    db.reviews.toArray(),
    db.plans.get(week),
  ])
  const own = ownReviews(games, reviews, names)
  const { repertoire: chosen, effort } = usePreferences.getState()
  if (existing && !renew && (existing.personal || own.length === 0)) return existing
  const known = new Set(
    (await db.attempts.toArray())
      .filter(({ kind, clean }) => kind === 'opening' && clean)
      .map(({ itemId }) => itemId),
  )
  const plan = makePlan(week, {
    gamesReviewed: own.length,
    weaknesses: findWeaknesses(own),
    openings: openingRecords(own),
    repertoire,
    studying: repertoire
      .filter(({ id }) => chosen.includes(id))
      .map((opening) => ({
        id: opening.id,
        title: opening.title,
        lines: opening.lines.length,
        known: opening.lines.filter((_, index) => known.has(lineId(opening, index))).length,
      })),
    effort,
  })
  await db.plans.put(plan)
  return plan
}
