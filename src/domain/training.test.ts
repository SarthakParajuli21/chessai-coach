import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import openings from '@/content/data/openings.json'
import repertoire from '@/content/data/repertoire.json'
import { endgames } from '@/content/endgames'
import { themeInfo, type Theme } from './coaching'
import { endgameOutcome } from './endgames'
import type { EngineLine } from './evaluation'
import { gameFromSans, goTo, newGame, statusOf } from './game'
import { familyOf, lineMoves, openingOf, type OpeningNames } from './openings'
import { makePlan, planProgress, trainingFor } from './plan'
import { START_FEN, turnOf } from './position'
import { extendSolution, hasOneAnswer, isRightMove, pickRow, puzzleCandidates } from './puzzles'
import { reviewGame, type PositionEval } from './review'
import { addWeeks, nextCard, nextRating, weekStart, type Attempt } from './training'

const names = openings as unknown as OpeningNames
const DAY = 86_400_000
const line = (cp: number, ...pv: string[]): EngineLine => ({
  score: { kind: 'cp', cp },
  depth: 10,
  pv,
})
const mate = (moves: number, winner: 'w' | 'b', ...pv: string[]): EngineLine => ({
  score: { kind: 'mate', moves, winner },
  depth: 10,
  pv,
})

describe('spaced repetition', () => {
  const now = 1_000_000
  const done = (clean: boolean, kind: Attempt['kind'] = 'tactics') => ({ kind, itemId: 'x', clean })
  it('brings back what was missed, later after each success, until it is learned', () => {
    let card = nextCard(undefined, done(false), now)
    expect(card).toMatchObject({ id: 'tactics:x', box: 0, due: now + DAY })
    for (const days of [3, 7, 21]) {
      card = nextCard(card ?? undefined, done(true), now)
      expect(card?.due).toBe(now + days * DAY)
    }
    expect(nextCard(card ?? undefined, done(false), now)?.box).toBe(0)
    expect(nextCard(card ?? undefined, done(true), now)).toBeNull()
  })
  it('repeats openings but not puzzles that were solved at once', () => {
    expect(nextCard(undefined, done(true), now)).toBeNull()
    expect(nextCard(undefined, done(true, 'opening'), now)?.box).toBe(1)
  })
})

it('moves the rating towards results, faster at first', () => {
  expect(nextRating(1000, 1000, 1, 0)).toBe(1024)
  expect(nextRating(1000, 1000, 0, 0)).toBe(976)
  expect(nextRating(1000, 1000, 0.5, 0)).toBe(1000)
  expect(nextRating(1000, 1000, 1, 20)).toBe(1010)
  expect(nextRating(1000, 1400, 1, 0)).toBeGreaterThan(nextRating(1000, 600, 1, 0))
  expect(nextRating(400, 400, 0, 0)).toBe(400)
})

it('starts weeks on Monday', () => {
  const sunday = new Date(2026, 11, 27, 23, 59).getTime()
  const monday = new Date(2026, 11, 28, 0, 0).getTime()
  expect(weekStart(monday)).toBe(monday)
  expect(weekStart(sunday)).toBe(new Date(2026, 11, 21).getTime())
  expect(addWeeks(monday, -1)).toBe(weekStart(sunday))
})

describe('puzzles', () => {
  it('needs one clear answer', () => {
    expect(hasOneAnswer([line(500, 'a2a3'), line(0, 'a2a4')], 'w')).toBe(true)
    expect(hasOneAnswer([line(500, 'a2a3'), line(450, 'a2a4')], 'w')).toBe(false)
    expect(hasOneAnswer([line(-500, 'a7a6'), line(0, 'a7a5')], 'b')).toBe(true)
    expect(hasOneAnswer([mate(2, 'w', 'a2a3'), line(900, 'a2a4')], 'w')).toBe(true)
    expect(hasOneAnswer([mate(2, 'w', 'a2a3'), mate(3, 'w', 'a2a4')], 'w')).toBe(false)
    expect(hasOneAnswer([mate(9, 'w', 'a2a3'), line(100, 'a2a4')], 'w')).toBe(false)
    expect(hasOneAnswer([line(500, 'a2a3')], 'w')).toBe(false)
  })

  // Scholar's mate, with Black's losing move the mistake.
  const sans = ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#']
  const game = gameFromSans(START_FEN, sans)
  const quiet = (uci: string): PositionEval => ({
    score: { kind: 'cp', cp: 20 },
    lines: [line(20, uci), line(10, uci === 'a2a3' ? 'a2a4' : 'a7a5')],
  })
  const evals: PositionEval[] = [
    quiet('e2e4'),
    quiet('e7e5'),
    quiet('f1c4'),
    quiet('b8c6'),
    quiet('d1h5'),
    { score: { kind: 'cp', cp: 0 }, lines: [line(0, 'g7g6'), line(50, 'd8e7')] },
    {
      score: { kind: 'mate', moves: 1, winner: 'w' },
      lines: [mate(1, 'w', 'h5f7'), line(-100, 'h5h3')],
    },
    { score: { kind: 'mate', moves: 0, winner: 'w' }, lines: [] },
  ]
  const candidates = (sansList: string[], color: 'w' | 'b', list = evals) => {
    const played = gameFromSans(START_FEN, sansList)
    return puzzleCandidates('g', played, list, reviewGame(played, list), color)
  }

  it('comes from what the player allowed or missed, and nothing else', () => {
    expect(candidates(sans, 'b')).toMatchObject([
      {
        id: 'g:6',
        fen: game.moves[5]?.fen,
        lead: { from: 'g8', to: 'f6' },
        solution: ['h5f7'],
        origin: { gameId: 'g', ply: 7, kind: 'allowed' },
        rating: null,
      },
    ])
    // White found the mate, so there is nothing for White to practice.
    expect(candidates(sans, 'w')).toEqual([])
    const missed = candidates([...sans.slice(0, 6), 'Qh3'], 'w', [
      ...evals.slice(0, 7),
      quiet('a7a6'),
    ])
    expect(missed).toMatchObject([{ solution: ['h5f7'], origin: { kind: 'missed' } }])
  })

  it('goes on for as long as there is only one good move', async () => {
    const [puzzle] = candidates(sans, 'b')
    if (!puzzle) throw new Error('No puzzle')
    const start = { ...puzzle, fen: '6k1/5ppp/8/8/8/8/5PPP/RR4K1 w - - 0 1', solution: ['g1f1'] }
    const answers = [
      [line(0, 'g8f8')],
      [line(900, 'a1a8'), line(0, 'a1a2')],
      [line(0, 'f8e7')],
      [line(900, 'a8b8'), line(890, 'a8a7')],
    ]
    const extended = await extendSolution(start, () => Promise.resolve(answers.shift() ?? []))
    expect(extended.solution).toEqual(['g1f1', 'g8f8', 'a1a8'])
  })

  it('accepts any checkmate, but not any other move', () => {
    const fen = '6k1/5ppp/8/8/8/8/5PPP/RR4K1 w - - 0 1'
    expect(isRightMove(fen, 'a1a8', 'a1a8')).toBe(true)
    expect(isRightMove(fen, 'a1a8', 'b1b8')).toBe(true)
    expect(isRightMove(fen, 'a1a8', 'a1a7')).toBe(false)
    expect(isRightMove(fen, 'a1a8', 'a1h8')).toBe(false)
  })

  it('picks an unseen puzzle of the right kind near the rating', () => {
    const rows = Array.from(
      { length: 30 },
      (_, i) => [`p${String(i)}`, '', '', 600 + i * 50, i % 2 ? 'fork' : 'pin mate'] as const,
    ).map((row) => [...row] as [string, string, string, number, string])
    const pick = (seen: string[], random = 0) =>
      pickRow(rows, { motif: 'pin', rating: 1000, seen: new Set(seen) }, random)
    expect(pick([])?.[0]).toBe('p8')
    expect(pick(['p8'])?.[0]).not.toBe('p8')
    expect(pick([], 0.99)?.[4]).toContain('pin')
    expect(pick(rows.map(([id]) => id))).toBeNull()
  })
})

describe('openings', () => {
  it('names a game by the most specific position it reached', () => {
    const { moves } = gameFromSans(START_FEN, 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 h6 a3 a6'.split(' '))
    expect(openingOf(moves, names)).toMatch(/^Italian Game/)
    expect(openingOf([], names)).toBeNull()
    // Reached by another move order.
    const { moves: other } = gameFromSans(START_FEN, 'Nf3 Nc6 e4 e5 Bc4'.split(' '))
    expect(openingOf(other, names)).toBe('Italian Game')
  })
  it('has legal practice lines, each ending in the right family', () => {
    for (const { lines, family } of repertoire) {
      expect(lines.length).toBeGreaterThan(1)
      expect(lines.some(({ name }) => familyOf(name) === family)).toBe(true)
      for (const { moves } of lines) expect(lineMoves(moves).length).toBeGreaterThan(5)
    }
  })
})

describe('endgames', () => {
  it('start with the user to move in a legal, unfinished position', () => {
    for (const { fen, side } of endgames) {
      expect(turnOf(fen)).toBe(side)
      expect(statusOf(newGame(fen)).over).toBe(false)
    }
  })
  it('are judged by their goal', () => {
    const mated = gameFromSans('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', ['Ra8#'])
    expect(endgameOutcome(mated, 'win', 'w')).toEqual({ over: true, success: true })
    expect(endgameOutcome(mated, 'draw', 'b')).toEqual({ over: true, success: false })
    const bare = gameFromSans('4k3/8/8/8/8/8/3q4/4K3 w - - 0 1', ['Kxd2'])
    expect(endgameOutcome(bare, 'win', 'b')).toEqual({ over: true, success: false })
    expect(endgameOutcome(bare, 'draw', 'w')).toEqual({ over: true, success: true })
  })
  it('count a draw as held after twenty moves, unless there is an enemy queen', () => {
    /** Kings wander for 39 half-moves without repeating a position. */
    const wander = (fen: string) => {
      const chess = new Chess(fen)
      const seen = new Set<string>()
      while (chess.history().length < 39) {
        const next = chess.moves({ verbose: true }).find(({ piece, after, captured }) => {
          const key = after.split(' ').slice(0, 2).join(' ')
          if (piece !== 'k' || captured || seen.has(key)) return false
          if (new Chess(after).isGameOver()) return false
          seen.add(key)
          return true
        })
        if (!next) throw new Error('Nowhere to go')
        chess.move(next)
      }
      return gameFromSans(fen, chess.history())
    }
    const held = wander('7k/8/8/8/8/8/8/K5r1 w - - 0 1')
    expect(endgameOutcome(held, 'draw', 'w')).toEqual({ over: true, success: true })
    expect(endgameOutcome(goTo(held, 38), 'draw', 'w').over).toBe(false)
    expect(endgameOutcome(held, 'win', 'w').over).toBe(false)
    const queened = wander('7k/8/8/8/8/8/8/K5q1 w - - 0 1')
    expect(endgameOutcome(queened, 'draw', 'w').over).toBe(false)
  })
})

describe('weekly plan', () => {
  const evidence = { gamesReviewed: 0, weaknesses: [], openings: [], repertoire: [] }
  const weakness = (theme: Theme, cost: number) => ({
    theme,
    cost,
    count: 3,
    games: 2,
    example: { gameId: 'g', ply: 1, san: 'e4' },
  })

  it('says so when there is nothing to go on', () => {
    const plan = makePlan(0, evidence)
    expect(plan.personal).toBe(false)
    expect(plan.items.map(({ task }) => task.type)).toEqual(['review', 'tactics', 'endgame'])
    expect(plan.items.map(({ reason }) => reason).join()).not.toMatch(/\d/)
  })

  it('follows the costliest weaknesses and quotes their numbers', () => {
    const plan = makePlan(0, {
      gamesReviewed: 6,
      weaknesses: [
        weakness('positional', 90),
        weakness('fork', 60),
        weakness('endgame', 30),
        weakness('pin', 20),
      ],
      openings: [
        { family: 'Italian Game', color: 'b', games: 4, score: 0, loss: 40 },
        { family: 'Italian Game', color: 'w', games: 1, score: 1, loss: 80 },
        { family: 'French Defense', color: 'b', games: 3, score: 0.5, loss: 12 },
      ],
      repertoire: [
        { id: 'italian', family: 'Italian Game', title: 'Italian', side: 'w' },
        { id: 'french', family: 'French Defense', title: 'French', side: 'b' },
      ],
    })
    expect(plan.personal).toBe(true)
    expect(plan.items.map(({ task }) => task)).toEqual([
      { type: 'review' },
      { type: 'tactics', motif: 'fork' },
      { type: 'tactics', motif: 'pin' },
      { type: 'opening', openingId: 'french' },
      { type: 'endgame' },
    ])
    expect(plan.items[1]?.reason).toContain('3 times in 2 games')
    expect(plan.items[1]?.reason).toContain('20 percentage points of winning chances each time')
  })

  it('includes an unfinished opening the user chose, and scales with the effort asked for', () => {
    const studying = [
      { id: 'known', title: 'Known', known: 3, lines: 3 },
      { id: 'london', title: 'London System', known: 1, lines: 4 },
    ]
    const plan = makePlan(0, { ...evidence, studying })
    expect(plan.items.find(({ task }) => task.type === 'opening')).toMatchObject({
      task: { openingId: 'london' },
      reason: 'It’s in your repertoire, and you know 1 of its 4 lines.',
    })
    const targets = (effort: 'light' | 'regular' | 'intense') =>
      makePlan(0, { ...evidence, effort }).items.map(({ target }) => target)
    expect(targets('regular')).toEqual([2, 10, 2])
    expect(targets('light')).toEqual([1, 5, 1])
    expect(targets('intense')).toEqual([4, 20, 4])
  })

  it('counts only solved exercises of the right kind', () => {
    const attempt = (change: Partial<Attempt>): Attempt => ({
      kind: 'tactics',
      itemId: 'x',
      motifs: ['fork'],
      clean: true,
      solved: true,
      ratingAfter: null,
      createdAt: 0,
      ...change,
    })
    const attempts = [
      attempt({}),
      attempt({ solved: false }),
      attempt({ motifs: ['pin'] }),
      attempt({ kind: 'opening', itemId: 'french:1' }),
      attempt({ kind: 'opening', itemId: 'italian:1' }),
    ]
    const item = { title: '', reason: '', target: 5 }
    const count = (task: Parameters<typeof planProgress>[0]['task']) =>
      planProgress({ ...item, task }, { reviews: 2, attempts })
    expect(count({ type: 'review' })).toBe(2)
    expect(count({ type: 'tactics', motif: 'fork' })).toBe(1)
    expect(count({ type: 'tactics', motif: null })).toBe(2)
    expect(count({ type: 'opening', openingId: 'french' })).toBe(1)
    expect(count({ type: 'endgame' })).toBe(0)
  })

  it('links every theme to real training or to none', () => {
    for (const theme of Object.keys(themeInfo) as Theme[]) {
      expect(trainingFor(theme) ?? '/training/').toMatch(/^\/training\//)
    }
    expect(trainingFor('positional')).toBeNull()
  })
})
