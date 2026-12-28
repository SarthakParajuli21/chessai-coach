import { describe, expect, it } from 'vitest'
import {
  fenAt,
  gameFromSans,
  goTo,
  moveLabel,
  newGame,
  playMove,
  statusOf,
  type Game,
} from './game'
import { parseFen, START_FEN } from './position'

const play = (...sans: string[]) => gameFromSans(START_FEN, sans)
const at = (fen: string) => newGame(fen)
const mustPlay = (game: Game, move: Parameters<typeof playMove>[1]) => {
  const next = playMove(game, move)
  if (!next) throw new Error('expected a legal move')
  return next
}

describe('moves', () => {
  it('rejects illegal moves', () => {
    expect(playMove(newGame(), { from: 'e2', to: 'e5' })).toBeNull()
    expect(playMove(newGame(), 'Ke2')).toBeNull()
  })

  it('castles on both sides, and not through check', () => {
    const fen = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'
    expect(fenAt(mustPlay(at(fen), { from: 'e1', to: 'g1' }))).toContain('R4RK1')
    expect(fenAt(mustPlay(at(fen), { from: 'e1', to: 'c1' }))).toContain('2KR3R')
    expect(playMove(at('4k3/8/8/8/8/5r2/8/4K2R w K - 0 1'), 'O-O')).toBeNull()
  })

  it('captures en passant only straight away', () => {
    const game = play('e4', 'a6', 'e5', 'd5')
    const taken = mustPlay(game, { from: 'e5', to: 'd6' })
    expect(taken.moves.at(-1)?.captured).toBe('p')
    expect(fenAt(taken)).toMatch(/^rnbqkbnr\/1pp1pppp\/p2P4\/8/)
    expect(playMove(play('e4', 'a6', 'e5', 'd5', 'a3', 'a5'), { from: 'e5', to: 'd6' })).toBeNull()
  })

  it.each(['q', 'r', 'b', 'n'] as const)('promotes to %s', (promotion) => {
    const game = mustPlay(at('8/P3k3/8/8/8/8/8/4K3 w - - 0 1'), { from: 'a7', to: 'a8', promotion })
    expect(fenAt(game).charAt(0)).toBe(promotion.toUpperCase())
  })

  it('undoes, redoes, and drops later moves when play changes', () => {
    const game = play('e4', 'e5', 'Nf3')
    const undone = goTo(game, 1)
    expect(fenAt(undone)).toBe(game.moves[0]?.fen)
    expect(fenAt(goTo(undone, 3))).toBe(fenAt(game))
    expect(mustPlay(undone, 'c5').moves.map(({ san }) => san)).toEqual(['e4', 'c5'])
    expect(goTo(game, 99).ply).toBe(3)
    expect(goTo(game, -1).ply).toBe(0)
  })

  it('numbers moves from a position where Black starts', () => {
    const fen = '4k3/8/8/8/8/8/4P3/4K3 b - - 0 10'
    expect([0, 1, 2].map((ply) => moveLabel(fen, ply))).toEqual(['10…', '11.', '11…'])
  })
})

describe('game endings', () => {
  it('finds checkmate and the winner', () => {
    expect(statusOf(play('f3', 'e5', 'g4', 'Qh4#'))).toMatchObject({
      reason: 'checkmate',
      winner: 'b',
    })
  })
  it.each([
    ['stalemate', '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'],
    ['insufficient-material', '8/8/4k3/8/8/3BK3/8/8 w - - 0 1'],
    ['fifty-moves', '4k3/8/8/8/8/8/8/R3K3 w - - 100 90'],
  ])('finds %s', (reason, fen) => {
    expect(statusOf(at(fen))).toMatchObject({ over: true, reason, winner: null })
  })
  it('finds threefold repetition, which needs the move history', () => {
    const shuffle = ['Nf3', 'Nf6', 'Ng1', 'Ng8']
    expect(statusOf(play(...shuffle)).over).toBe(false)
    expect(statusOf(play(...shuffle, ...shuffle))).toMatchObject({ reason: 'repetition' })
  })
})

describe('parseFen', () => {
  it('accepts a full FEN and the common four-field form', () => {
    expect(parseFen(` ${START_FEN} `)).toEqual({ ok: true, fen: START_FEN })
    expect(parseFen(START_FEN.split(' ').slice(0, 4).join(' '))).toEqual({
      ok: true,
      fen: START_FEN,
    })
  })
  it('drops castling rights that can’t be used', () => {
    expect(parseFen('4k3/8/8/8/8/8/8/4K2R w KQkq - 0 1')).toEqual({
      ok: true,
      fen: '4k3/8/8/8/8/8/8/4K2R w K - 0 1',
    })
  })
  it.each([
    ['nonsense', 'hello'],
    ['a missing king', '8/8/8/8/8/8/8/K7 w - - 0 1'],
    ['the waiting side in check', '4k3/4R3/8/8/8/8/8/4K3 w - - 0 1'],
    ['touching kings', '8/8/8/3kK3/8/8/8/8 w - - 0 1'],
    ['too many pieces', 'QQQQQQQQ/QQQQQQQQ/8/8/8/8/k7/7K b - - 0 1'],
    ['a pawn on the last rank', 'P3k3/8/8/8/8/8/8/4K3 w - - 0 1'],
  ])('rejects %s', (_, fen) => {
    expect(parseFen(fen).ok).toBe(false)
  })
})
