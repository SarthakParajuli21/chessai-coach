import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { START_FEN } from '@/domain/position'
import { useLineTrainer } from './useLineTrainer'

afterEach(() => {
  vi.useRealTimers()
})

it('replies on time however often its callback changes, and calls the latest one', () => {
  vi.useFakeTimers()
  const moves = ['e2e4', 'e7e5']
  const first = vi.fn()
  const latest = vi.fn()
  const { result, rerender } = renderHook(
    ({ onFinish }) => useLineTrainer({ startFen: START_FEN, moves, side: 'w', onFinish }),
    { initialProps: { onFinish: first } },
  )
  act(() => {
    result.current.play('e4')
  })
  act(() => {
    vi.advanceTimersByTime(300)
  })
  rerender({ onFinish: latest })
  act(() => {
    vi.advanceTimersByTime(149)
  })
  expect(result.current.game.ply).toBe(1)
  act(() => {
    vi.advanceTimersByTime(1)
  })
  expect(result.current).toMatchObject({ finish: 'solved', game: { ply: 2 } })
  expect(first).not.toHaveBeenCalled()
  expect(latest).toHaveBeenCalledExactlyOnceWith({ solved: true, hinted: false, mistaken: false })
})
