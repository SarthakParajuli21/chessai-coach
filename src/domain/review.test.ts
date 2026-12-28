import { expect, it } from 'vitest'
import type { Score } from './evaluation'
import { gameFromSans } from './game'
import { START_FEN } from './position'
import {
  accuracyFromLoss,
  alternatives,
  findWeaknesses,
  phaseAccuracy,
  qualityFromLoss,
  reviewGame,
  summarize,
  type PositionEval,
} from './review'

const evalOf = (score: number | Score, ...firstMoves: string[]): PositionEval => {
  const value: Score = typeof score === 'number' ? { kind: 'cp', cp: score } : score
  return { score: value, lines: firstMoves.map((uci) => ({ score: value, depth: 12, pv: [uci] })) }
}

it.each([
  [0, 'excellent'],
  [2, 'good'],
  [5, 'inaccuracy'],
  [10, 'mistake'],
  [15, 'blunder'],
])('a loss of %d is %s', (loss, quality) => {
  expect(qualityFromLoss(loss)).toBe(quality)
})

it('gives full accuracy to a perfect move and none to a disaster', () => {
  expect(accuracyFromLoss(0)).toBeCloseTo(100, 1)
  expect(accuracyFromLoss(100)).toBe(0)
})

const foolsMate = gameFromSans(START_FEN, ['f3', 'e5', 'g4', 'Qh4#'])
const foolsMateEvals = [
  evalOf(30, 'e2e4', 'd2d4'),
  evalOf(-60, 'e7e5', 'd7d5'),
  evalOf(-60, 'e2e4', 'd2d4'),
  evalOf({ kind: 'mate', moves: 1, winner: 'b' }, 'd8h4', 'd7d5'),
  { score: { kind: 'mate', moves: 0, winner: 'b' }, lines: [] } satisfies PositionEval,
]

it('reviews each move from its own side', () => {
  const moves = reviewGame(foolsMate, foolsMateEvals)
  expect(moves.map(({ quality }) => quality)).toEqual(['inaccuracy', 'best', 'blunder', 'best'])
  expect(moves[2]?.explanation.theme).toBe('allowed-mate')
  expect(moves[2]?.better).toEqual(['e4'])
  expect(moves[3]?.explanation.text).toContain('Checkmate')
  expect(summarize(moves, 'b').accuracy).toBeCloseTo(100, 1)
  expect(summarize(moves, 'w').counts).toMatchObject({ inaccuracy: 1, blunder: 1 })
})

it('needs an evaluation for every position', () => {
  expect(() => reviewGame(foolsMate, foolsMateEvals.slice(1))).toThrow()
})

it('marks missed wins and missed quick mates', () => {
  const fen = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1'
  const game = gameFromSans(fen, ['Ra2'])
  const mate = evalOf({ kind: 'mate', moves: 1, winner: 'w' }, 'a1a8', 'g1f2')
  const [thrown] = reviewGame(game, [mate, evalOf(0, 'g7g6', 'h7h6')])
  expect(thrown).toMatchObject({ quality: 'blunder', missedWin: true })
  // Still winning easily, but overlooking mate in one is worth pointing out.
  const [slow] = reviewGame(game, [mate, evalOf(1000, 'g7g6', 'h7h6')])
  expect(slow).toMatchObject({ quality: 'inaccuracy', missedWin: false })
  expect(slow?.explanation.theme).toBe('missed-mate')
})

it('doesn’t judge the only legal move', () => {
  const game = gameFromSans('7k/8/8/8/8/8/1r6/K7 w - - 0 1', ['Kxb2'])
  const [move] = reviewGame(game, [evalOf(0, 'a1b2'), evalOf(-900, 'h8g8', 'h8g7')])
  expect(move?.quality).toBe('forced')
})

it('judges a move by the legal moves available, not by how many lines the engine gave', () => {
  const game = gameFromSans(START_FEN, ['g4'])
  const [move] = reviewGame(game, [evalOf(30, 'e2e4'), evalOf(-150, 'e7e5', 'd7d5')])
  expect(move?.quality).toBe('blunder')
})

it('ranks one side’s weaknesses by cost', () => {
  const moves = reviewGame(foolsMate, foolsMateEvals)
  const weaknesses = findWeaknesses([
    { gameId: 'a', playerColor: 'w', moves },
    { gameId: 'b', playerColor: 'w', moves },
  ])
  expect(weaknesses.map(({ theme, count, games }) => [theme, count, games])).toEqual([
    ['allowed-mate', 2, 2],
    ['opening', 2, 2],
  ])
  expect(weaknesses[0]?.example).toEqual({ gameId: 'a', ply: 3, san: 'g4' })
  expect(findWeaknesses([{ gameId: 'a', playerColor: 'b', moves }])).toEqual([])
})

it('marks a move that was the only good one, and says what its explanation rests on', () => {
  const moves = reviewGame(foolsMate, foolsMateEvals)
  // Mate is proven by the engine's line. A good move has nothing to prove.
  expect(moves[2]?.explanation.basis).toBe('engine')
  expect(moves[1]?.explanation.basis).toBeNull()

  const only = reviewGame(gameFromSans(START_FEN, ['e4']), [
    {
      score: { kind: 'cp', cp: 0 },
      lines: [
        { score: { kind: 'cp', cp: 0 }, depth: 12, pv: ['e2e4'] },
        { score: { kind: 'cp', cp: -400 }, depth: 12, pv: ['d2d4'] },
      ],
    },
    evalOf(0, 'e7e5'),
  ])
  expect(only[0]?.onlyMove).toBe(true)
  expect(summarize(only, 'w').onlyMoves).toBe(1)
  expect(moves[1]?.onlyMove).toBe(false)
})

it('offers other moves only when they are about as good, and not the one played', () => {
  const line = (cp: number, uci: string) => ({
    score: { kind: 'cp', cp } as const,
    depth: 12,
    pv: [uci],
  })
  const before = {
    score: { kind: 'cp', cp: 30 } as const,
    lines: [line(30, 'e2e4'), line(25, 'd2d4'), line(-200, 'g2g4')],
  }
  expect(alternatives(before, START_FEN, { color: 'w', san: 'a3' })).toEqual(['d4'])
  expect(alternatives(before, START_FEN, { color: 'w', san: 'd4' })).toEqual([])
  expect(alternatives(undefined, START_FEN, { color: 'w', san: 'd4' })).toEqual([])
})

it('gives accuracy for each part of the game that was reached', () => {
  const moves = reviewGame(foolsMate, foolsMateEvals)
  expect(phaseAccuracy(moves, 'b')).toMatchObject({ middlegame: null, endgame: null })
  expect(phaseAccuracy(moves, 'b').opening).toBeCloseTo(100, 1)
})
