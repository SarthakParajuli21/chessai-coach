import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import type { Score } from '@/domain/evaluation'
import { gameFromSans } from '@/domain/game'
import { START_FEN } from '@/domain/position'
import { reviewGame, type PositionEval } from '@/domain/review'
import { db, deleteGame, saveGame, type SavedGame, type SavedReview } from './db'
import { loadProgress } from './progress'
import { usePlaySession } from './sessions'

const sans = ['f3', 'e5', 'g4', 'Qh4#']
const game: SavedGame = {
  id: 'one',
  white: 'You',
  black: 'Stockfish',
  result: '0-1',
  date: '2026.12.28',
  event: '',
  startFen: START_FEN,
  sans,
  playerColor: 'w',
  source: 'play',
  assisted: false,
  createdAt: 1,
}
const evaluated = (score: Score, uci: string): PositionEval => ({
  score,
  lines: [uci, 'a2a3'].map((move) => ({ score, depth: 10, pv: [move] })),
})
const cp = (value: number, uci: string) => evaluated({ kind: 'cp', cp: value }, uci)
const evals: PositionEval[] = [
  cp(30, 'e2e4'),
  cp(-60, 'e7e5'),
  cp(-60, 'e2e4'),
  evaluated({ kind: 'mate', moves: 1, winner: 'b' }, 'd8h4'),
  { score: { kind: 'mate', moves: 0, winner: 'b' }, lines: [] },
]
const review: SavedReview = {
  gameId: 'one',
  depth: 10,
  createdAt: 2,
  evals,
  moves: reviewGame(gameFromSans(START_FEN, sans), evals),
}

beforeEach(async () => {
  await db.games.clear()
  await db.reviews.clear()
})

it('drops a review only when the moves change', async () => {
  await saveGame(game)
  await db.reviews.put(review)
  await saveGame({ ...game, assisted: true })
  expect(await db.reviews.count()).toBe(1)
  await saveGame({ ...game, sans: ['e4'] })
  expect(await db.reviews.count()).toBe(0)
})

it('keeps the original date and the chosen side when a game is saved again', async () => {
  await saveGame(game)
  await db.games.update('one', { playerColor: 'b' })
  await saveGame({ ...game, sans: ['e4'], createdAt: 999 })
  expect(await db.games.get('one')).toMatchObject({
    createdAt: 1,
    playerColor: 'b',
    sans: ['e4'],
  })
})

it('deletes a game with its review', async () => {
  await saveGame(game)
  await db.reviews.put(review)
  await deleteGame('one')
  expect([await db.games.count(), await db.reviews.count()]).toEqual([0, 0])
})

it('totals only games where the user’s side is known', async () => {
  expect(await loadProgress()).toEqual({
    gamesReviewed: 0,
    accuracy: null,
    blundersPerGame: null,
    puzzlesSolved: 0,
    weaknesses: [],
  })
  await db.games.bulkPut([game, { ...game, id: 'two', playerColor: null }])
  await db.reviews.bulkPut([review, { ...review, gameId: 'two' }])
  const progress = await loadProgress()
  expect(progress).toMatchObject({ gamesReviewed: 1, blundersPerGame: 1 })
  expect(progress.weaknesses[0]?.theme).toBe('allowed-mate')
})

it('restores a game in progress and ignores a damaged one', async () => {
  const stored = {
    setup: { opponent: 'engine', levelId: 'casual', playerColor: 'w' },
    game: { startFen: START_FEN, sans: ['e4', 'e5'], ply: 1 },
    resigned: null,
    assisted: false,
    gameId: 'x',
  }
  const load = async (state: unknown) => {
    usePlaySession.setState(usePlaySession.getInitialState())
    localStorage.setItem('chessai-play', JSON.stringify({ state, version: 0 }))
    await usePlaySession.persist.rehydrate()
    return usePlaySession.getState()
  }
  expect((await load(stored)).game).toMatchObject({ ply: 1, moves: [{ san: 'e4' }, { san: 'e5' }] })
  expect((await load({ ...stored, game: { ...stored.game, sans: ['Ke5'] } })).setup).toBeNull()
})
