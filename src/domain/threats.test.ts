import { expect, it } from 'vitest'
import { START_FEN } from './position'
import { forcingMoves, pawnFeatures } from './threats'

it('lists checks, captures by size, and pieces in danger', () => {
  expect(forcingMoves(START_FEN)).toEqual({ checks: [], captures: [], inDanger: [] })
  // Scholar's mate: captures with check are listed once, as checks.
  const facts = forcingMoves('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4')
  expect(facts.checks.toSorted()).toEqual(['Bxf7+', 'Qxe5+', 'Qxf7#'])
  expect(facts.captures).toEqual(['Qxh7'])
  // The queen is attacked by a knight. The pawn on e4 is attacked too, and nothing defends it.
  expect(facts.inDanger).toEqual(['queen on h5', 'pawn on e4'])
})

it('orders captures by what they win, and includes en passant', () => {
  expect(forcingMoves('4k3/8/8/2q1p3/3P4/8/8/4K3 w - - 0 1').captures).toEqual(['dxc5', 'dxe5'])
  expect(forcingMoves('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1').captures).toEqual(['exd6'])
})

it('does not call a defended piece attacked by its equal in danger', () => {
  // Rooks face each other and both are defended.
  expect(forcingMoves('3rk3/8/8/8/8/8/8/3RK3 w - - 0 1').inDanger).toEqual([])
  expect(forcingMoves('3rk3/8/8/8/8/8/8/3R2K1 w - - 0 1').inDanger).toEqual(['rook on d1'])
})

it('reads doubled, isolated and passed pawns off the board', () => {
  const fen = '4k3/p6p/8/3p4/8/3P4/P2P2P1/4K3 w - - 0 1'
  expect(pawnFeatures(fen, 'w')).toEqual({
    doubled: ['d'],
    isolated: ['d3', 'a2', 'd2', 'g2'],
    passed: [],
  })
  expect(pawnFeatures('4k3/8/8/1p6/P7/8/8/4K3 w - - 0 1', 'w').passed).toEqual([])
  // Once the pawns have gone past each other, neither can stop the other.
  expect(pawnFeatures('4k3/8/P7/8/1p6/8/8/4K3 w - - 0 1', 'w').passed).toEqual(['a6'])
  expect(pawnFeatures('4k3/8/P7/8/1p6/8/8/4K3 w - - 0 1', 'b').passed).toEqual(['b4'])
})
