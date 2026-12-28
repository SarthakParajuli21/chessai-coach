import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { gameFromSans } from '@/domain/game'
import { START_FEN } from '@/domain/position'
import { reviewGame, type PositionEval } from '@/domain/review'
import { createBackup, restoreBackup } from './backup'
import { db, type SavedGame, type SavedReview } from './db'
import { usePreferences } from './preferences'
import { recordAttempt } from './training'

const game: SavedGame = {
  id: 'one',
  white: 'You',
  black: 'Rival',
  result: '1-0',
  date: '2026.12.28',
  event: '',
  startFen: START_FEN,
  sans: ['e4', 'e5'],
  playerColor: 'w',
  source: 'import',
  assisted: false,
  ratedAgainst: null,
  createdAt: 1,
}
const at = (...moves: string[]): PositionEval => ({
  score: { kind: 'cp', cp: 20 },
  lines: moves.map((uci) => ({ score: { kind: 'cp', cp: 20 }, depth: 10, pv: [uci] })),
})
const evals = [at('e2e4', 'd2d4'), at('e7e5', 'c7c5'), at('g1f3', 'd2d4')]
const review: SavedReview = {
  gameId: 'one',
  depth: 10,
  createdAt: 2,
  evals,
  moves: reviewGame(gameFromSans(START_FEN, game.sans), evals),
}
const tables = ['games', 'reviews', 'puzzles', 'attempts', 'cards'] as const
const dump = async () =>
  Object.fromEntries(
    await Promise.all(tables.map(async (name) => [name, await db.table(name).toArray()] as const)),
  )
const clear = () => Promise.all(db.tables.map((table) => table.clear()))

beforeEach(async () => {
  await clear()
  usePreferences.setState({ repertoire: [] })
  await db.games.put(game)
  await db.reviews.put({ ...review, puzzlesBuilt: true })
  await db.puzzles.put({
    id: 'one:1:missed',
    gameId: 'one',
    fen: START_FEN,
    lead: null,
    solution: ['e2e4'],
    motifs: ['fork'],
    rating: null,
    origin: { gameId: 'one', ply: 1, kind: 'missed' },
  })
  await recordAttempt({
    kind: 'opening',
    itemId: 'italian:0',
    motifs: [],
    solved: true,
    hinted: false,
    mistaken: true,
    puzzleRating: null,
  })
})

it('brings everything back into an empty browser', async () => {
  usePreferences.getState().setInRepertoire('italian', true)
  const before = await dump()
  const backup = await createBackup()
  await clear()
  usePreferences.setState({ repertoire: [] })
  expect(await restoreBackup(backup)).toEqual({ games: 1, reviews: 1, attempts: 1, skipped: 0 })
  const after = await dump()
  const withoutIds = ({ attempts, ...rest }: typeof before) => ({
    ...rest,
    attempts: attempts?.map((attempt: object) => ({ ...attempt, id: 0 })),
  })
  expect(withoutIds(after)).toEqual(withoutIds(before))
  expect(usePreferences.getState().repertoire).toEqual(['italian'])
})

it('adds nothing twice, and never replaces what is already here', async () => {
  const backup = await createBackup()
  await db.games.update('one', { playerColor: 'b' })
  expect(await restoreBackup(backup)).toEqual({ games: 0, reviews: 0, attempts: 0, skipped: 0 })
  expect((await db.games.get('one'))?.playerColor).toBe('b')
  expect(await db.attempts.count()).toBe(1)
})

it('does not attach a review to a game whose moves have changed', async () => {
  const backup = await createBackup()
  await db.games.update('one', { sans: ['d4'] })
  await db.reviews.clear()
  expect((await restoreBackup(backup)).reviews).toBe(0)
  expect(await db.reviews.count()).toBe(0)
})

it('leaves out damaged entries and keeps the rest', async () => {
  const backup = JSON.parse(await createBackup()) as { games: object[]; attempts: object[] }
  await clear()
  backup.games.push(
    { ...game, id: 'illegal', sans: ['Ke5'] },
    { ...game, id: 'position', startFen: 'nonsense' },
    { id: 'empty' },
  )
  backup.attempts.push({ kind: 'cooking' })
  expect(await restoreBackup(JSON.stringify(backup))).toMatchObject({ games: 1, skipped: 4 })
})

it.each([
  'not json',
  '[]',
  '{}',
  '{"app":"other","version":1}',
  '{"app":"chessai-coach","version":9}',
])('refuses %s', async (text) => {
  await expect(restoreBackup(text)).rejects.toThrow(/backup/)
  expect(await db.games.count()).toBe(1)
})

it('drops puzzles made for the other side, so they are looked for again', async () => {
  const backup = await createBackup()
  await db.games.update('one', { playerColor: 'b' })
  await db.reviews.clear()
  await db.puzzles.clear()
  await restoreBackup(backup)
  expect(await db.puzzles.count()).toBe(0)
  expect((await db.reviews.get('one'))?.puzzlesBuilt).toBe(false)
})

it('remembers that a game was searched, even when it held no puzzles', async () => {
  await db.puzzles.clear()
  const backup = await createBackup()
  await clear()
  await restoreBackup(backup)
  expect((await db.reviews.get('one'))?.puzzlesBuilt).toBe(true)
})

it('brings back no reminder for something learned since, or for a puzzle that is gone', async () => {
  const due = { kind: 'tactics' as const, box: 0, due: 1 }
  await db.cards.put({ ...due, id: 'tactics:gone:3', itemId: 'gone:3' })
  const backup = await createBackup()
  await db.cards.clear()
  await restoreBackup(backup)
  expect(await db.cards.count()).toBe(0)
})

it('leaves out entries with a time that no calendar has', async () => {
  const backup = JSON.parse(await createBackup()) as { games: SavedGame[] }
  await clear()
  backup.games = [game, { ...game, id: 'two', createdAt: 1e300 }]
  expect(await restoreBackup(JSON.stringify(backup))).toMatchObject({ games: 1, skipped: 1 })
})
