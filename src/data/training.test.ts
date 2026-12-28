import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Score } from '@/domain/evaluation'
import { gameFromSans } from '@/domain/game'
import { START_FEN } from '@/domain/position'
import { reviewGame, type PositionEval } from '@/domain/review'
import { weekStart } from '@/domain/training'
import { db, deleteGame, setPlayerColor, type SavedGame, type SavedReview } from './db'
import { loadProgress, ownReviews } from './progress'
import { buildPuzzles, ensurePlan, nextPuzzle, recordAttempt, type Outcome } from './training'

const DAY = 86_400_000
const NOW = new Date(2026, 11, 30, 12).getTime()
const sans = ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#']
const game: SavedGame = {
  id: 'one',
  white: 'Rival',
  black: 'You',
  result: '1-0',
  date: '2026.12.28',
  event: '',
  startFen: START_FEN,
  sans,
  playerColor: 'b',
  source: 'import',
  assisted: false,
  createdAt: NOW,
}
const position = (score: Score, best: string, other: string): PositionEval => ({
  score,
  lines: [
    { score, depth: 10, pv: [best] },
    { score: { kind: 'cp', cp: 0 }, depth: 10, pv: [other] },
  ],
})
const even: Score = { kind: 'cp', cp: 10 }
const evals: PositionEval[] = [
  position(even, 'e2e4', 'd2d4'),
  position(even, 'e7e5', 'c7c5'),
  position(even, 'f1c4', 'g1f3'),
  position(even, 'b8c6', 'g8f6'),
  position(even, 'd1h5', 'g1f3'),
  position(even, 'g7g6', 'd8e7'),
  position({ kind: 'mate', moves: 1, winner: 'w' }, 'h5f7', 'h5h3'),
  { score: { kind: 'mate', moves: 0, winner: 'w' }, lines: [] },
]
const review: SavedReview = {
  gameId: 'one',
  depth: 10,
  createdAt: NOW,
  evals,
  moves: reviewGame(gameFromSans(START_FEN, sans), evals),
}
const engine = { search: () => Promise.reject(new Error('Not needed: the solution ends in mate')) }
const signal = new AbortController().signal

const outcome = (change: Partial<Outcome> = {}): Outcome => ({
  kind: 'tactics',
  itemId: 'p',
  motifs: ['fork'],
  solved: true,
  hinted: false,
  mistaken: false,
  puzzleRating: 1000,
  ...change,
})

beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()))
})

it.each(['2024.9999999999.01', '2024.02.31', '2024.05', ''])(
  'falls back to the day a game was saved when its date is %j',
  (date) => {
    expect(ownReviews([{ ...game, date }], [review])[0]?.playedAt).toBe(NOW)
  },
)

describe('attempts', () => {
  it('rate a puzzle once, and schedule it when it was missed', async () => {
    expect((await recordAttempt(outcome({ solved: false, mistaken: true }), NOW)).ratingAfter).toBe(
      976,
    )
    expect(await db.cards.get('tactics:p')).toMatchObject({ box: 0, due: NOW + DAY })
    expect((await recordAttempt(outcome(), NOW + 1)).ratingAfter).toBeNull()
    // Solving it again straight away doesn't push it further into the future.
    expect(await db.cards.get('tactics:p')).toMatchObject({ box: 0, due: NOW + DAY })
    await recordAttempt(outcome(), NOW + DAY)
    expect(await db.cards.get('tactics:p')).toMatchObject({ box: 1, due: NOW + 4 * DAY })
  })

  it('give half a point with hints, and no rating for the user’s own positions', async () => {
    const hinted = await recordAttempt(outcome({ hinted: true }), NOW)
    expect(hinted).toMatchObject({ clean: false, solved: true, ratingAfter: 1000 })
    const own = await recordAttempt(outcome({ itemId: 'q', puzzleRating: null }), NOW)
    expect(own).toMatchObject({ clean: true, ratingAfter: null })
  })

  it('count on the dashboard once per puzzle, and only when solved alone', async () => {
    await recordAttempt(outcome(), NOW)
    await recordAttempt(outcome(), NOW)
    await recordAttempt(outcome({ itemId: 'q', hinted: true }), NOW)
    await recordAttempt(outcome({ itemId: 'r', kind: 'opening' }), NOW)
    expect((await loadProgress()).puzzlesSolved).toBe(1)
  })
})

describe('puzzles from games', () => {
  beforeEach(async () => {
    await db.games.put(game)
    await db.reviews.put(review)
  })

  it('are saved, chosen first, and removed with the game', async () => {
    expect(await buildPuzzles(engine, game, review, signal)).toBe(1)
    expect((await db.reviews.get('one'))?.puzzlesBuilt).toBe(true)
    const next = await nextPuzzle('recommended', 'normal', NOW)
    expect(next?.puzzle).toMatchObject({ id: 'one:6', solution: ['h5f7'] })
    expect(next?.why).toBe(
      'From your game against Rival. You’re on the other side now: punish the move you played.',
    )
    await recordAttempt(outcome({ itemId: 'one:6', solved: false, puzzleRating: null }), NOW)
    expect(await nextPuzzle('games', 'normal', NOW)).toBeNull()
    expect(await nextPuzzle('due', 'normal', NOW)).toBeNull()
    expect((await nextPuzzle('due', 'normal', NOW + DAY))?.puzzle.id).toBe('one:6')
    await deleteGame('one')
    expect([await db.puzzles.count(), await db.cards.count()]).toEqual([0, 0])
  })

  it('are looked for again when the user says they played the other side', async () => {
    await buildPuzzles(engine, game, review, signal)
    await setPlayerColor('one', 'w')
    expect(await db.puzzles.count()).toBe(0)
    expect((await db.reviews.get('one'))?.puzzlesBuilt).toBe(false)
    expect(await buildPuzzles(engine, { ...game, playerColor: 'w' }, review, signal)).toBe(0)
  })
})

it('chooses library puzzles by theme and level, never one already tried', async () => {
  const first = await nextPuzzle('fork', 'normal', NOW, () => 0)
  expect(first?.puzzle.motifs).toContain('fork')
  expect(Math.abs((first?.puzzle.rating ?? 0) - 1000)).toBeLessThan(100)
  await recordAttempt(outcome({ itemId: first?.puzzle.id ?? '' }), NOW)
  const second = await nextPuzzle('fork', 'normal', NOW, () => 0)
  expect(second?.puzzle.id).not.toBe(first?.puzzle.id)
  const hard = await nextPuzzle('fork', 'hard', NOW, () => 0)
  expect(hard?.puzzle.rating).toBeGreaterThan(second?.puzzle.rating ?? Infinity)
})

it('keeps a week’s plan, but makes it personal once there is a reviewed game', async () => {
  const starter = await ensurePlan(NOW)
  expect(starter).toMatchObject({ personal: false, week: weekStart(NOW) })
  await db.games.put(game)
  await db.reviews.put(review)
  const personal = await ensurePlan(NOW)
  expect(personal.personal).toBe(true)
  expect(personal.items.some(({ task }) => task.type === 'tactics' && task.motif === 'mate')).toBe(
    true,
  )
  await db.reviews.clear()
  expect(await ensurePlan(NOW)).toEqual(personal)
})

it('leaves out games played with hints, and orders by the date played', () => {
  const own = (change: Partial<SavedGame>) => ownReviews([{ ...game, ...change }], [review])
  expect(own({ source: 'play', assisted: true })).toEqual([])
  expect(own({ playerColor: null })).toEqual([])
  expect(own({ date: '2020.01.02' })[0]?.playedAt).toBe(new Date(2020, 0, 2).getTime())
  expect(own({ date: '????.??.??' })[0]?.playedAt).toBe(NOW)
  expect(own({})[0]?.opponent).toBe('Rival')
})

it('upgrades reviews saved by the first version without losing anything', async () => {
  db.close()
  await db.delete()
  const old = new Dexie('chessai-coach')
  old.version(1).stores({ games: 'id, createdAt', reviews: 'gameId' })
  await old.table('games').put(game)
  const oldMoves = review.moves.map(({ explanation, ...move }) => ({
    ...move,
    phase: undefined,
    explanation: { theme: explanation.theme, text: 'old', tip: null },
  }))
  await old.table('reviews').put({ ...review, moves: oldMoves })
  // A review whose game is gone must not stop the upgrade.
  await old.table('reviews').put({ ...review, gameId: 'orphan', moves: oldMoves })
  old.close()
  await db.open()
  expect(await db.games.get('one')).toEqual(game)
  expect((await db.reviews.get('one'))?.moves).toEqual(review.moves)
  expect(await db.reviews.count()).toBe(2)
})

it('adds the newer findings to reviews saved by the second version, and keeps all training', async () => {
  await recordAttempt(outcome(), NOW)
  const attempts = await db.attempts.toArray()
  db.close()
  await db.delete()
  const old = new Dexie('chessai-coach')
  old.version(1).stores({ games: 'id, createdAt', reviews: 'gameId' })
  old.version(2).stores({
    puzzles: 'id, gameId',
    attempts: '++id, createdAt, [kind+itemId]',
    cards: 'id, due',
    plans: 'week',
  })
  await old.table('games').put(game)
  await old.table('attempts').bulkPut(attempts)
  const moves = review.moves.map(({ explanation, onlyMove, ...move }) => {
    const { basis, ...rest } = explanation
    expect([basis, onlyMove]).toHaveLength(2)
    return { ...move, explanation: rest }
  })
  await old.table('reviews').put({ ...review, puzzlesBuilt: true, moves })
  old.close()
  await db.open()
  expect(await db.reviews.get('one')).toEqual({ ...review, puzzlesBuilt: true })
  expect(await db.attempts.toArray()).toEqual(attempts)
})

it('discards puzzles when the side changes or the game goes while they are being found', async () => {
  await db.games.put(game)
  await db.reviews.put(review)
  await setPlayerColor('one', 'w')
  // Started before the change, when the user was still Black.
  expect(await buildPuzzles(engine, game, review, signal)).toBe(0)
  expect(await db.puzzles.count()).toBe(0)
  expect((await db.reviews.get('one'))?.puzzlesBuilt).toBe(false)
  await deleteGame('one')
  expect(await buildPuzzles(engine, game, review, signal)).toBe(0)
  expect(await db.puzzles.count()).toBe(0)
})
