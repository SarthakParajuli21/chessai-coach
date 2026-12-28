import { Chess } from 'chess.js'
import { expect, it } from 'vitest'
import { operaGame } from './featuredGame'

it('the featured line is legal, forced and ends in mate', () => {
  const chess = new Chess(operaGame.fen)
  const [first, reply, mate] = operaGame.moves
  chess.move(first.san)
  expect(chess.moves()).toEqual([reply.san])
  chess.move(reply.san)
  chess.move(mate.san)
  expect(chess.isCheckmate()).toBe(true)
})
