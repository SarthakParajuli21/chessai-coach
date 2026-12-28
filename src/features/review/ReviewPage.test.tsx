import 'fake-indexeddb/auto'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { expect, it, vi } from 'vitest'
import { db } from '@/data/db'
import { START_FEN } from '@/domain/position'
import type { SearchRequest } from '@/engine/engineClient'
import { ReviewPage } from './ReviewPage'

const { createStockfish } = vi.hoisted(() => ({ createStockfish: vi.fn() }))
vi.mock('@/engine/stockfish', () => ({ createStockfish }))
// The graph needs a real layout, and isn't what is tested here.
vi.mock('./EvalGraph', () => ({ EvalGraph: () => null }))

it('uses one engine for the review, the puzzle search and a second review', async () => {
  createStockfish.mockImplementation(() => ({
    dispose: () => undefined,
    search: ({ depth }: SearchRequest) => {
      const score = { kind: 'cp', cp: 0 }
      const lines = [{ score, depth, pv: ['a2a3'] }]
      return Promise.resolve({ depth, nodesPerSecond: 0, bestMove: 'a2a3', lines })
    },
  }))
  await db.games.put({
    id: 'one',
    white: 'You',
    black: 'Rival',
    result: '*',
    date: '',
    event: '',
    startFen: START_FEN,
    sans: ['e4', 'e5'],
    playerColor: 'w',
    source: 'import',
    assisted: false,
    createdAt: 1,
  })
  render(
    <MemoryRouter initialEntries={['/games/one']}>
      <Routes>
        <Route path="/games/:gameId" element={<ReviewPage />} />
      </Routes>
    </MemoryRouter>,
  )
  await userEvent.click(await screen.findByRole('button', { name: 'Start review' }))
  await screen.findByText(/No position had a missed tactic/)
  const first = (await db.reviews.get('one'))?.createdAt ?? Infinity
  await userEvent.click(screen.getByRole('button', { name: 'Review again' }))
  await waitFor(async () => {
    const review = await db.reviews.get('one')
    expect(review?.createdAt).toBeGreaterThan(first)
    expect(review?.puzzlesBuilt).toBe(true)
  })
  expect(createStockfish).toHaveBeenCalledTimes(1)
})
