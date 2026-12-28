import { expect, it } from 'vitest'
import openings from '@/content/data/openings.json'
import tree from '@/content/data/openingTree.json'
import { gameFromSans } from './game'
import {
  continuations,
  leftRepertoire,
  ownMoves,
  positionKey,
  scoreOf,
  type OpeningNames,
  type Repertoire,
} from './openings'
import { START_FEN } from './position'

const names = openings as unknown as OpeningNames
const game = (moves: string) => gameFromSans(START_FEN, moves.split(' ')).moves
const italian: Repertoire = {
  id: 'italian',
  family: 'Italian Game',
  title: 'Italian Game',
  side: 'w',
  level: 1,
  idea: '',
  lines: [
    { name: 'a', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3' },
    { name: 'b', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3' },
  ],
}

it('lists named continuations, the widest first, and counts agree with the list', () => {
  const first = continuations(START_FEN, names, tree)
  expect(first.slice(0, 2).map(({ san }) => san)).toEqual(['e4', 'd4'])
  expect(first[0]?.name).toBe('King’s Pawn Game'.replace('’', "'"))
  const fen = game('e4 e5 Nf3 Nc6').at(-1)?.fen ?? ''
  expect(continuations(fen, names, tree).find(({ san }) => san === 'Bc4')?.name).toBe(
    'Italian Game',
  )
  // The end of a named line leads nowhere.
  expect(continuations('8/8/8/4k3/8/8/8/4K2R w - - 0 1', names, tree)).toEqual([])
  for (const key of Object.keys(names)) expect(tree).toHaveProperty([key])
})

it('counts what was played from a position, once per game, with the user’s results', () => {
  const played = (moves: string, color: 'w' | 'b', result: string) => {
    const sans = moves.split(' ')
    return { sans, fens: [START_FEN, ...game(moves).map(({ fen }) => fen)], color, result }
  }
  expect(
    ownMoves(START_FEN, [
      played('e4 e5', 'w', '1-0'),
      played('e4 c5', 'w', '1/2-1/2'),
      // Knights go out and back, so the starting position comes up twice.
      played('Nf3 Nf6 Ng1 Ng8 e4', 'w', '0-1'),
      played('d4', 'b', '*'),
    ]),
  ).toEqual([
    { san: 'e4', games: 2, score: 0.75 },
    { san: 'Nf3', games: 1, score: 0 },
    { san: 'd4', games: 1, score: null },
  ])
  // A position that ends the game has no move after it.
  const end = game('e4 e5').at(-1)?.fen ?? ''
  expect(ownMoves(end, [played('e4 e5', 'w', '1-0')])).toEqual([])
})

it('scores results for either side', () => {
  expect([scoreOf('1-0', 'w'), scoreOf('1-0', 'b'), scoreOf('0-1', 'b')]).toEqual([1, 0, 1])
  expect([scoreOf('1/2-1/2', 'b'), scoreOf('*', 'w')]).toEqual([0.5, null])
})

it('finds where the user left the repertoire, and not where the opponent did', () => {
  const left = (moves: string, color: 'w' | 'b' = 'w') =>
    leftRepertoire(START_FEN, game(moves), color, [italian])
  expect(left('e4 e5 Nf3 Nc6 Bb5')).toEqual({
    index: 4,
    played: 'Bb5',
    expected: ['Bc4'],
    openings: ['Italian Game'],
  })
  // The same position by another order of moves.
  expect(left('Nf3 Nc6 e4 e5 Bb5')?.played).toBe('Nf3')
  expect(left('e4 Nc6 Nf3 e5 Bb5')).toBeNull()
  expect(left('e4 c5 d4')).toBeNull()
  expect(left('e4 e5 Nf3 Nc6 Bc4 Nf6 d3 h6 a3')).toBeNull()
  expect(left('d4', 'b')).toBeNull()
  expect(positionKey(START_FEN)).toBe('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -')
})

it('names only the openings that have a line through the position', () => {
  const reply = (title: string, moves: string): Repertoire => ({
    ...italian,
    id: title,
    title,
    side: 'b',
    lines: [{ name: title, moves }],
  })
  const chosen = [reply('Caro-Kann', 'e4 c6 d4 d5'), reply('French', 'e4 e6 d4 d5')]
  expect(leftRepertoire(START_FEN, game('e4 e5'), 'b', chosen)).toMatchObject({
    expected: ['c6', 'e6'],
    openings: ['Caro-Kann', 'French'],
  })
  expect(leftRepertoire(START_FEN, game('e4 c6 d4 g6'), 'b', chosen)?.openings).toEqual([
    'Caro-Kann',
  ])
})
