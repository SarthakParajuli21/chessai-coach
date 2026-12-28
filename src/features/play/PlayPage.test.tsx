import 'fake-indexeddb/auto'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, expect, it, vi } from 'vitest'
import { db } from '@/data/db'
import { usePlaySession } from '@/data/sessions'
import { fenAt, playMove } from '@/domain/game'
import { START_FEN } from '@/domain/position'
import type { SearchRequest, SearchResult } from '@/engine/engineClient'
import { PlayPage } from './PlayPage'

interface Search {
  request: SearchRequest
  signal: AbortSignal
  resolve: (result: SearchResult) => void
}
const { searches } = vi.hoisted(() => ({ searches: [] as Search[] }))

vi.mock('@/engine/stockfish', () => ({
  createStockfish: () => ({
    dispose: () => undefined,
    search: (request: SearchRequest, { signal }: { signal: AbortSignal }) =>
      new Promise((resolve, reject) => {
        searches.push({ request, signal, resolve })
        signal.addEventListener('abort', () => {
          reject(new DOMException('Search cancelled', 'AbortError'))
        })
      }),
  }),
}))

const renderPlay = () =>
  render(
    <MemoryRouter>
      <PlayPage />
    </MemoryRouter>,
  )
const click = (name: string) => userEvent.click(screen.getByRole('button', { name }))
const play = (san: string) => {
  act(() => {
    const { game, setGame } = usePlaySession.getState()
    const next = playMove(game, san)
    if (!next) throw new Error('Illegal move in test')
    setGame(next)
  })
}

beforeEach(async () => {
  searches.length = 0
  await db.games.clear()
  usePlaySession.setState(usePlaySession.getInitialState())
})

it('cancels a hint when the player moves, so the opponent can answer', async () => {
  usePlaySession.getState().start({ opponent: 'engine', levelId: 'club', playerColor: 'w' })
  renderPlay()
  await click('Hint')
  expect(searches).toHaveLength(1)
  expect(searches[0]?.signal.aborted).toBe(false)
  play('e4')
  await waitFor(() => {
    expect(searches).toHaveLength(2)
  })
  expect(searches[0]?.signal.aborted).toBe(true)
  expect(searches[1]).toMatchObject({ request: { moves: ['e2e4'] }, signal: { aborted: false } })
  expect(screen.queryByText(/couldn’t give a hint/)).not.toBeInTheDocument()
})

it('cancels a hint when the page is left', async () => {
  usePlaySession.getState().start({ opponent: 'engine', levelId: 'club', playerColor: 'w' })
  const { unmount } = renderPlay()
  await click('Hint')
  unmount()
  expect(searches[0]?.signal.aborted).toBe(true)
})

it('saves a finished game once, however often it is looked through or reopened', async () => {
  usePlaySession.getState().start({ opponent: 'human', levelId: 'club', playerColor: 'w' })
  const put = vi.spyOn(db.games, 'put')
  const { unmount } = renderPlay()
  for (const san of ['f3', 'e5', 'g4', 'Qh4#']) play(san)
  await waitFor(() => {
    expect(put).toHaveBeenCalledTimes(1)
  })
  await waitFor(() => {
    expect(usePlaySession.getState().savedAs).not.toBeNull()
  })
  const [saved] = await db.games.toArray()
  expect(saved).toMatchObject({ result: '0-1', sans: ['f3', 'e5', 'g4', 'Qh4#'] })

  for (const name of ['First move', 'Next move', 'Last move', 'Undo', 'Redo']) await click(name)
  unmount()
  renderPlay()
  await screen.findByText('Checkmate. Black wins.')
  await click('Previous move')
  expect(put).toHaveBeenCalledTimes(1)
  expect((await db.games.toArray())[0]?.createdAt).toBe(saved?.createdAt)

  // Taking back the losing move and finishing differently updates the same game.
  await click('Previous move')
  play('e4')
  play('Qh4+')
  play('g3')
  play('Qxg3+')
  play('hxg3')
  await click('Resign')
  await waitFor(async () => {
    expect((await db.games.toArray())[0]?.sans).toContain('hxg3')
  })
  expect(await db.games.toArray()).toHaveLength(1)
  expect((await db.games.toArray())[0]?.createdAt).toBe(saved?.createdAt)
  expect(fenAt(usePlaySession.getState().game)).not.toBe(START_FEN)
  put.mockRestore()
})

it('rates a game against a rated level only without hints, take-backs or a custom start', async () => {
  const finish = async (prepare: () => void, startFen?: string) => {
    usePlaySession
      .getState()
      .start({ opponent: 'engine', levelId: 'club', playerColor: 'w' }, startFen)
    const { unmount } = renderPlay()
    prepare()
    await click('Resign')
    await waitFor(() => {
      expect(usePlaySession.getState().savedAs).not.toBeNull()
    })
    const { gameId } = usePlaySession.getState()
    unmount()
    return (await db.games.get(gameId))?.ratedAgainst
  }
  const opening = () => {
    play('e4')
    play('e5')
  }
  expect(await finish(opening)).toBe(1500)
  const lookedBack = () => {
    opening()
    act(() => {
      const { game, setGame } = usePlaySession.getState()
      setGame({ ...game, ply: 0 })
      setGame({ ...game, ply: 2 })
    })
  }
  expect(await finish(lookedBack)).toBe(1500)
  const tookBack = () => {
    opening()
    act(() => {
      const { game, setGame } = usePlaySession.getState()
      setGame({ ...game, ply: 0 })
    })
    play('d4')
    play('d5')
  }
  expect(await finish(tookBack)).toBeNull()
  const hinted = () => {
    opening()
    act(() => {
      usePlaySession.getState().markAssisted()
    })
  }
  expect(await finish(hinted)).toBeNull()
  // A queen up from the start would say nothing about the player.
  const queenOdds = START_FEN.replace('rnbqkbnr', 'rnb1kbnr')
  expect(await finish(opening, queenOdds)).toBeNull()
})
