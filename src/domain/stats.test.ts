import { expect, it } from 'vitest'
import type { Theme } from './coaching'
import type { Motif } from './motifs'
import type { Quality, ReviewedMove } from './review'
import {
  endingRecords,
  endingType,
  gamePoints,
  gameResults,
  motifRecords,
  openingRecords,
  phaseLosses,
  ratingHistory,
  recentActivity,
  playingRating,
  recentChange,
  tacticsRating,
  trainingWeeks,
  type OwnReview,
} from './stats'
import { addWeeks, weekStart, type Attempt } from './training'

const move = (
  color: 'w' | 'b',
  quality: Quality,
  loss: number,
  extra: { phase?: ReviewedMove['phase']; theme?: Theme; motif?: Motif } = {},
): ReviewedMove => ({
  ply: 1,
  san: 'e4',
  color,
  quality,
  missedWin: false,
  onlyMove: false,
  phase: extra.phase ?? 'opening',
  loss,
  accuracy: 100 - loss,
  explanation: {
    theme: extra.theme ?? null,
    motif: extra.motif ?? null,
    basis: null,
    text: '',
    tip: null,
  },
  better: null,
})
const review = (change: Partial<OwnReview>): OwnReview => ({
  gameId: 'g',
  playerColor: 'w',
  opponent: 'Them',
  playedAt: 0,
  result: '1-0',
  opening: 'Italian Game: Main Line',
  fens: [],
  moves: [move('w', 'blunder', 20), move('b', 'mistake', 12), move('w', 'best', 0)],
  ...change,
})
const attempt = (change: Partial<Attempt>): Attempt => ({
  kind: 'tactics',
  itemId: 'x',
  motifs: ['fork'],
  clean: true,
  solved: true,
  ratingAfter: 1000,
  createdAt: 0,
  ...change,
})

it('makes a point for each game from the user’s moves only, in order of play', () => {
  const points = gamePoints([
    review({ gameId: 'late', playedAt: 5 }),
    review({ gameId: 'early', playedAt: 1, playerColor: 'b' }),
    review({ gameId: 'empty', moves: [] }),
  ])
  expect(points).toMatchObject([
    { gameId: 'early', accuracy: 88, blunders: 0, mistakes: 1 },
    { gameId: 'late', accuracy: 90, blunders: 1, mistakes: 0 },
  ])
})

it('compares recent form only when there are enough games', () => {
  const points = Array.from({ length: 10 }, (_, i) => ({
    gameId: 'g',
    opponent: 'Them',
    playedAt: i,
    inaccuracies: 0,
    mistakes: 0,
    blunders: 0,
    accuracy: i < 5 ? 70 : 80,
  }))
  expect(recentChange(points, ({ accuracy }) => accuracy)).toEqual({ recent: 80, earlier: 70 })
  expect(recentChange(points.slice(1), ({ accuracy }) => accuracy)).toBeNull()
})

it('groups openings by family and side, costliest first', () => {
  expect(
    openingRecords([
      review({}),
      review({ opening: 'Italian Game', result: '1/2-1/2' }),
      review({ playerColor: 'b', result: '0-1' }),
      review({ opening: null }),
      review({ opening: 'French Defense', result: '*' }),
    ]),
  ).toEqual([
    { family: 'Italian Game', color: 'w', games: 2, score: 0.75, loss: 20 },
    { family: 'French Defense', color: 'w', games: 1, score: null, loss: 20 },
    { family: 'Italian Game', color: 'b', games: 1, score: 1, loss: 12 },
  ])
})

it('separates missed from allowed tactics and counts puzzle results', () => {
  const records = motifRecords(
    [
      review({
        moves: [
          move('w', 'blunder', 20, { theme: 'fork', motif: 'fork' }),
          move('w', 'mistake', 12, { theme: 'missed-material', motif: 'fork' }),
          move('b', 'blunder', 30, { theme: 'pin', motif: 'pin' }),
          move('w', 'best', 0, { motif: 'mate' }),
        ],
      }),
    ],
    [attempt({}), attempt({ clean: false }), attempt({ kind: 'opening', motifs: [] })],
  )
  expect(records).toEqual([{ motif: 'fork', missed: 1, allowed: 1, tried: 2, clean: 1 }])
})

it('averages losses over games that reached each phase', () => {
  expect(
    phaseLosses([
      review({}),
      review({ moves: [move('w', 'good', 4), move('w', 'mistake', 10, { phase: 'endgame' })] }),
    ]),
  ).toEqual([
    { phase: 'opening', games: 2, loss: 12 },
    { phase: 'endgame', games: 1, loss: 10 },
  ])
})

it('counts training by week, with empty weeks included', () => {
  const now = new Date(2026, 11, 30).getTime()
  const monday = weekStart(now)
  const weeks = trainingWeeks(
    [
      attempt({ createdAt: now }),
      attempt({ createdAt: monday - 1, kind: 'endgame' }),
      attempt({ createdAt: addWeeks(monday, -20) }),
    ],
    now,
    3,
  )
  expect(weeks.map(({ tactics, opening, endgame }) => [tactics, opening, endgame])).toEqual([
    [0, 0, 0],
    [0, 0, 1],
    [1, 0, 0],
  ])
})

it('gives no rating without enough evidence', () => {
  const nine = Array.from({ length: 9 }, (_, i) => attempt({ createdAt: i, ratingAfter: 900 + i }))
  expect(tacticsRating(nine)).toEqual({ rating: null, count: 9, needed: 10 })
  expect(tacticsRating([...nine, attempt({ ratingAfter: null })]).rating).toBeNull()
  expect(tacticsRating([attempt({ createdAt: 99, ratingAfter: 1234 }), ...nine]).rating).toBe(1234)
  const game = (score: 0 | 0.5 | 1) => ({ opponentRating: 1500, score })
  expect(playingRating([1, 1, 1, 0].map((s) => game(s as 0 | 1))).rating).toBeNull()
  expect(playingRating([1, 0, 1, 0, 0.5].map((s) => game(s as 0 | 0.5 | 1))).rating).toBe(1500)
  expect(playingRating([1, 1, 1, 1, 1].map((s) => game(s as 1))).rating).toBe(1900)
})

it('counts results from the user’s side, and leaves out games they only studied', () => {
  expect(
    gameResults([
      { playerColor: 'w', result: '1-0' },
      { playerColor: 'b', result: '1-0' },
      { playerColor: 'b', result: '1/2-1/2' },
      { playerColor: 'w', result: '*' },
      { playerColor: null, result: '1-0' },
    ]),
  ).toEqual({ games: 4, wins: 1, draws: 1, losses: 1 })
})

it('sorts endgames by the pieces left', () => {
  const type = (pieces: string) => endingType(`${pieces} w - - 0 1`)
  expect(type('4k3/pp6/8/8/8/8/PP6/4K3')).toBe('pawns')
  expect(type('r3k3/pp6/8/8/8/8/PP6/R3K3')).toBe('rooks')
  expect(type('4k3/pp6/8/8/8/8/PP6/3QK3')).toBe('queens')
  expect(type('2b1k3/pp6/8/8/8/8/PP6/1N2K3')).toBe('minor')
  expect(type('2b1k3/pp6/8/8/8/8/PP6/R3K3')).toBe('mixed')
})

it('adds up the user’s losses in endgames by type, per game', () => {
  const rooks = 'r3k3/8/8/8/8/8/8/R3K3 w - - 0 1'
  const slip = move('w', 'mistake', 12, { phase: 'endgame' })
  const records = endingRecords([
    review({ fens: [rooks], moves: [slip, slip, move('b', 'blunder', 50, { phase: 'endgame' })] }),
    review({ fens: [rooks], moves: [move('w', 'best', 0, { phase: 'endgame' })] }),
    review({ fens: [rooks], moves: [move('w', 'blunder', 40)] }),
  ])
  expect(records).toEqual([{ type: 'rooks', games: 2, loss: 12 }])
})

it('follows the rating through rated puzzles only', () => {
  expect(
    ratingHistory([
      attempt({ createdAt: 3, ratingAfter: 1030 }),
      attempt({ createdAt: 2, ratingAfter: null }),
      attempt({ createdAt: 1, ratingAfter: 1010 }),
    ]),
  ).toEqual([
    { n: 1, rating: 1010, createdAt: 1 },
    { n: 2, rating: 1030, createdAt: 3 },
  ])
})

it('groups recent activity by local day', () => {
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour).getTime()
  expect(
    recentActivity(
      [at(27, 23)],
      [at(28, 0)],
      [
        { kind: 'tactics', createdAt: at(28, 9) },
        { kind: 'tactics', createdAt: at(28, 23) },
      ],
    ),
  ).toEqual([
    { day: at(28, 0), games: 0, reviews: 1, tactics: 2, opening: 0, endgame: 0 },
    { day: at(27, 0), games: 1, reviews: 0, tactics: 0, opening: 0, endgame: 0 },
  ])
  expect(recentActivity([], [], [])).toEqual([])
})
