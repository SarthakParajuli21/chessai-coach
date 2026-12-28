// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import library from '@/content/data/puzzles.json'
import { endgames } from '@/content/endgames'
import { endgameOutcome } from '@/domain/endgames'
import { gameFromSans, newGame, playMove, statusOf } from '@/domain/game'
import { parsePgn } from '@/domain/pgn'
import { START_FEN } from '@/domain/position'
import {
  extendSolution,
  isRightMove,
  puzzleCandidates,
  puzzleFromRow,
  type LibraryRow,
} from '@/domain/puzzles'
import { findWeaknesses, reviewGame, summarize } from '@/domain/review'
import { analyzeGame } from '@/engine/analyzeGame'
import { EngineClient } from '@/engine/engineClient'
import { levels } from '@/engine/levels'
import { createPort } from './engine'

let engine: EngineClient
beforeAll(() => {
  engine = new EngineClient(createPort)
})
afterAll(() => {
  engine.dispose()
})

const review = async (sans: string[], depth = 10) => {
  const game = gameFromSans(START_FEN, sans)
  const evals = await analyzeGame(engine, game, {
    gameId: sans.join(),
    depth,
    signal: new AbortController().signal,
    onProgress: () => undefined,
  })
  return { evals, moves: reviewGame(game, evals) }
}

describe('Stockfish', () => {
  it('returns the number of lines asked for, best first', async () => {
    const { lines, depth } = await engine.search({
      gameId: 'test',
      startFen: START_FEN,
      moves: [],
      depth: 10,
      lines: 3,
    })
    expect(depth).toBe(10)
    expect(lines).toHaveLength(3)
    const scores = lines.map(({ score }) => (score.kind === 'cp' ? score.cp : NaN))
    expect(scores).toEqual([...scores].sort((a, b) => b - a))
  })

  it('finds a mate and says who gives it', async () => {
    const mate = await engine.search({
      gameId: 'mate',
      startFen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16',
      moves: [],
      depth: 10,
    })
    expect(mate.bestMove).toBe('b3b8')
    expect(mate.lines[0]?.score).toEqual({ kind: 'mate', moves: 2, winner: 'w' })
  })

  it('carries on after a search is cancelled', async () => {
    const controller = new AbortController()
    const long = engine.search(
      { gameId: 'test', startFen: START_FEN, moves: [], depth: 40 },
      { signal: controller.signal },
    )
    setTimeout(() => {
      controller.abort()
    }, 150)
    await expect(long).rejects.toThrow('cancelled')
    const next = await engine.search({
      gameId: 'test',
      startFen: START_FEN,
      moves: ['f2f3', 'e7e5', 'g2g4'],
      depth: 6,
    })
    expect(next.bestMove).toBe('d8h4')
  })

  it.each(levels)('plays a legal move at $name level', async ({ search }) => {
    const { bestMove } = await engine.search({
      ...search,
      gameId: 'test',
      startFen: START_FEN,
      moves: ['e2e4'],
    })
    expect(bestMove).toMatch(/^[a-h][78][a-h][56]$|^[bg]8[a-h]6$/)
  })
})

describe('game review', () => {
  it('spots the blunder and the mate in a short game', async () => {
    const { moves } = await review(['f3', 'e5', 'g4', 'Qh4#'])
    expect(moves[2]).toMatchObject({ san: 'g4', quality: 'blunder' })
    expect(moves[2]?.explanation).toMatchObject({
      theme: 'allowed-mate',
      text: 'This allows Qh4#, which is checkmate.',
    })
    expect(moves[3]?.quality).toBe('best')
  })

  it('explains a hung queen', async () => {
    const { moves } = await review(['e4', 'e5', 'Qh5', 'Nc6', 'Qxf7+', 'Kxf7'])
    expect(moves[4]).toMatchObject({ quality: 'blunder', explanation: { theme: 'hanging-piece' } })
    expect(moves[4]?.explanation.text).toContain('queen')
  })

  it('reviews a master game without blaming the winner', async () => {
    const opera = parsePgn(
      `1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5
10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`,
    ).games[0]
    if (!opera) throw new Error('PGN not read')
    const { moves } = await review(
      opera.game.moves.map(({ san }) => san),
      12,
    )
    const white = summarize(moves, 'w')
    const black = summarize(moves, 'b')
    expect(white.counts.blunder).toBe(0)
    expect(white.accuracy ?? 0).toBeGreaterThan(black.accuracy ?? 100)
    expect(findWeaknesses([{ gameId: 'x', playerColor: 'b', moves }]).length).toBeGreaterThan(0)
    for (const move of moves) expect(move.explanation.text).not.toMatch(/undefined|NaN|null/)
  })

  it('handles a game that passes through a repetition', async () => {
    const shuffle = ['Nf3', 'Nf6', 'Ng1', 'Ng8']
    const { evals } = await review([...shuffle, ...shuffle, 'e4'], 6)
    expect(evals).toHaveLength(10)
  })
}, 60_000)

describe('training', () => {
  const signal = new AbortController().signal
  const lines = async (fen: string, depth = 12) =>
    (await engine.search({ gameId: 'training', startFen: fen, moves: [], depth, lines: 2 })).lines

  it('turns a real missed tactic into a puzzle with one answer', async () => {
    // Légal's trap: Black takes the queen and is mated by the minor pieces.
    const sans = 'e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1 a3'.split(' ')
    const { evals, moves } = await review(sans, 12)
    const game = gameFromSans(START_FEN, sans)
    const candidates = puzzleCandidates('legal', game, evals, moves, 'w')
    const missed = candidates.find(({ origin }) => origin?.kind === 'missed')
    expect(missed?.solution).toEqual(['c4f7'])
    if (!missed) return
    const puzzle = await extendSolution(missed, lines)
    expect(puzzle.solution).toEqual(['c4f7', 'e8e7', 'c3d5'])
    const replay = gameFromSans(puzzle.fen, puzzle.solution)
    expect(statusOf(replay)).toMatchObject({ over: true, reason: 'checkmate', winner: 'w' })
  })

  it('agrees with the library’s answers', async () => {
    const rows = library as unknown as LibraryRow[]
    const sample = rows.filter((_, index) => index % 60 === 30).map(puzzleFromRow)
    let agreed = 0
    for (const { fen, solution } of sample) {
      const { bestMove } = await engine.search(
        { gameId: fen, startFen: fen, moves: [], depth: 14 },
        { signal },
      )
      if (bestMove && isRightMove(fen, solution[0] ?? '', bestMove)) agreed += 1
    }
    expect(sample.length).toBeGreaterThan(8)
    expect(agreed / sample.length).toBeGreaterThanOrEqual(0.9)
  }, 60_000)

  it.each(['two-rooks', 'queen', 'pawn-draw', 'lucena', 'opposition', 'passive-rook'])(
    'reaches the goal of the %s endgame with good play',
    async (id) => {
      const endgame = endgames.find((candidate) => candidate.id === id)
      if (!endgame) throw new Error('No such endgame')
      let game = newGame(endgame.fen)
      const outcome = () => endgameOutcome(game, endgame.goal, endgame.side)
      while (!outcome().over && game.ply < 110) {
        const { bestMove } = await engine.search({
          gameId: id,
          startFen: game.startFen,
          moves: game.moves.map(({ uci }) => uci),
          depth: 14,
          moveTime: 200,
        })
        game = playMove(game, bestMove ?? '') ?? game
      }
      expect(outcome()).toEqual({ over: true, success: true })
    },
    60_000,
  )
})
