import 'fake-indexeddb/auto'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, expect, it, vi } from 'vitest'
import { db } from '@/data/db'
import type { NextPuzzle } from '@/data/training'
import { planProgress } from '@/domain/plan'
import { STARTING_RATING } from '@/domain/training'
import { TacticsPage } from './TacticsPage'

const { next } = vi.hoisted((): { next: NextPuzzle } => ({
  next: {
    why: 'From the puzzle library.',
    puzzle: {
      id: 'p',
      fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',
      lead: null,
      solution: ['a1a8'],
      motifs: ['back-rank-mate'],
      rating: 1000,
      origin: null,
    },
  },
}))
vi.mock('@/data/training', async (original) => ({
  ...(await original<typeof import('@/data/training')>()),
  nextPuzzle: () => Promise.resolve(next),
}))

beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()))
})

const open = async () => {
  render(
    <MemoryRouter>
      <TacticsPage />
    </MemoryRouter>,
  )
  await screen.findByText('Find the best move for White.')
}
const play = async (san: string) => {
  await userEvent.type(screen.getByLabelText('Type a move'), `${san}{Enter}`)
}
const planned = async () =>
  planProgress(
    { task: { type: 'tactics', motif: 'back-rank-mate' }, title: '', reason: '', target: 10 },
    { reviews: 0, attempts: await db.attempts.toArray() },
  )

it('counts a puzzle solved after a mistake as practice, but still as a miss', async () => {
  await open()
  await play('Ra7')
  await screen.findByText('Ra7 isn’t it. Try again.')
  await waitFor(async () => {
    expect(await db.attempts.count()).toBe(1)
  })
  const [missed] = await db.attempts.toArray()
  const card = await db.cards.get('tactics:p')
  expect(missed).toMatchObject({ solved: false, clean: false })
  expect(missed?.ratingAfter).toBeLessThan(STARTING_RATING)
  expect(card?.box).toBe(0)
  expect(await planned()).toBe(0)

  await play('Ra8#')
  await screen.findByText('Solved, with some help.')
  await waitFor(async () => {
    expect(await planned()).toBe(1)
  })
  // Nothing but `solved` has changed.
  expect(await db.attempts.toArray()).toEqual([{ ...missed, solved: true }])
  expect(await db.cards.toArray()).toEqual([card])
})

it('doesn’t count a puzzle whose solution was shown after a mistake', async () => {
  await open()
  await play('Ra7')
  await userEvent.click(await screen.findByRole('button', { name: 'Show the solution' }))
  await screen.findByText('Here is the solution.')
  await waitFor(async () => {
    expect(await db.attempts.count()).toBe(1)
  })
  expect(await planned()).toBe(0)
})
