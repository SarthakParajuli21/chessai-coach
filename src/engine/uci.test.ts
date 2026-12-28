import { expect, it } from 'vitest'
import { parseBestMove, parseInfo } from './uci'

const info =
  'info depth 14 seldepth 21 multipv 2 score cp 32 nodes 62285 nps 468308 time 133 pv d2d4 d7d5'

it('reads depth, rank, speed and moves', () => {
  expect(parseInfo(info, 'w')).toEqual({
    depth: 14,
    rank: 2,
    nodesPerSecond: 468308,
    score: { kind: 'cp', cp: 32 },
    pv: ['d2d4', 'd7d5'],
  })
})

it('converts scores to White’s side', () => {
  expect(parseInfo(info, 'b')?.score).toEqual({ kind: 'cp', cp: -32 })
  const mate = (value: number) => `info depth 5 score mate ${String(value)} pv a1a8`
  expect(parseInfo(mate(2), 'b')?.score).toEqual({ kind: 'mate', moves: 2, winner: 'b' })
  expect(parseInfo(mate(-2), 'b')?.score).toEqual({ kind: 'mate', moves: 2, winner: 'w' })
})

it('ignores partial and unrelated reports', () => {
  expect(parseInfo('info depth 9 score cp 20 lowerbound pv e2e4', 'w')).toBeNull()
  expect(parseInfo('info string hello', 'w')).toBeNull()
  expect(parseInfo('info depth 0 score mate 0', 'w')).toBeNull()
})

it('reads the best move', () => {
  expect(parseBestMove('bestmove e2e4 ponder e7e5')).toBe('e2e4')
  expect(parseBestMove('bestmove (none)')).toBeNull()
  expect(parseBestMove('readyok')).toBeUndefined()
})
