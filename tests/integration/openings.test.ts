// @vitest-environment node
import { afterAll, beforeAll, expect, it } from 'vitest'
import repertoire from '@/content/data/repertoire.json'
import { openingMistakes } from '@/content/openingMistakes'
import { winChanceFor } from '@/domain/evaluation'
import { fenAt, gameFromSans } from '@/domain/game'
import { opposite, START_FEN, turnOf } from '@/domain/position'
import { EngineClient } from '@/engine/engineClient'
import { createPort } from './engine'

let engine: EngineClient
beforeAll(() => {
  engine = new EngineClient(createPort)
})
afterAll(() => {
  engine.dispose()
})
const evaluate = async (fen: string) => {
  const result = await engine.search({ gameId: fen, startFen: fen, moves: [], depth: 15 })
  const score = result.lines[0]?.score
  if (!score) throw new Error('No evaluation')
  return score
}

it('has a typical mistake for every opening', () => {
  const covered = new Set(openingMistakes.map(({ openingId }) => openingId))
  expect(repertoire.map(({ id }) => id).filter((id) => !covered.has(id))).toEqual([])
})

it.each(openingMistakes)(
  '$mistake after $moves is a real mistake, and $punish answers it',
  async ({ moves, mistake, punish }) => {
    const answer = punish.split(' ')
    expect(answer.length % 2).toBe(1)
    const game = gameFromSans(START_FEN, [...moves.split(' '), mistake, ...answer])
    const at = moves.split(' ').length
    const before = fenAt(game, at)
    const culprit = turnOf(before)
    const [stood, stands, answered] = [
      await evaluate(before),
      await evaluate(fenAt(game, at + 1)),
      answer.at(-1)?.endsWith('#') ? null : await evaluate(fenAt(game, at + 2)),
    ]
    expect(winChanceFor(stood, culprit) - winChanceFor(stands, culprit)).toBeGreaterThan(9)
    if (!answered) return
    const winner = opposite(culprit)
    expect(winChanceFor(stands, winner) - winChanceFor(answered, winner)).toBeLessThan(6)
  },
)
