import { expect, it } from 'vitest'
import { describeScore, formatScore, winChance, winChanceFor, type Score } from './evaluation'

const cp = (value: number): Score => ({ kind: 'cp', cp: value })

it('turns scores into winning chances', () => {
  expect(winChance(cp(0))).toBe(50)
  expect(winChance(cp(100))).toBeCloseTo(59.1, 1)
  expect(winChance(cp(100)) + winChance(cp(-100))).toBeCloseTo(100)
  expect(winChance({ kind: 'mate', moves: 3, winner: 'b' })).toBe(0)
  expect(winChanceFor({ kind: 'mate', moves: 3, winner: 'b' }, 'b')).toBe(100)
})

it.each<[Score, string]>([
  [cp(35), '+0.35'],
  [cp(-120), '-1.20'],
  [cp(0), '0.00'],
  [{ kind: 'mate', moves: 3, winner: 'w' }, 'M3'],
  [{ kind: 'mate', moves: 2, winner: 'b' }, '-M2'],
  [{ kind: 'mate', moves: 0, winner: 'b' }, '0-1'],
])('formats %j as %s', (score, text) => {
  expect(formatScore(score)).toBe(text)
})

it('describes scores in words', () => {
  expect(describeScore(cp(-20))).toBe('The position is about equal')
  expect(describeScore(cp(-600))).toBe('Black is winning')
  expect(describeScore({ kind: 'mate', moves: 2, winner: 'w' })).toBe(
    'White can force checkmate in 2',
  )
})
