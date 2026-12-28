import { expect, it } from 'vitest'
import { gameFromSans } from './game'
import { parsePgn, splitPgn, toPgn, type GameDetails } from './pgn'
import { START_FEN } from './position'

const details: GameDetails = {
  white: 'Ada',
  black: 'Ben',
  date: '2026.12.28',
  event: 'Club night',
  result: '1-0',
}

it('writes a game that reads back the same', () => {
  const game = gameFromSans(START_FEN, ['e4', 'e5', 'Nf3', 'Nc6'])
  const { games, errors } = parsePgn(toPgn(game, details))
  expect(errors).toEqual([])
  expect(games).toEqual([{ game, details }])
})

it('keeps a custom starting position, promotion and result', () => {
  const game = gameFromSans('8/P3k3/8/8/8/8/8/4K3 b - - 0 10', ['Kd7', 'a8=Q'])
  const pgn = toPgn(game, details)
  expect(pgn).toContain('10. ... Kd7 11. a8=Q 1-0')
  expect(parsePgn(pgn).games[0]?.game).toEqual(game)
})

it('writes names with quotes safely', () => {
  const pgn = toPgn(gameFromSans(START_FEN, ['e4']), { ...details, white: 'A "Rook" \\ B' })
  expect(parsePgn(pgn).games[0]?.details.white).toBe("A 'Rook' ' B")
})

it('reads annotated games with comments, variations, marks and zeros for castling', () => {
  const pgn = `\uFEFF[White "A"]\r\n[Black "B"]\r\n[Result "1/2-1/2"]\r\n
1. e4! {best [%clk 0:10:00]} e5 $1 (1... c5 2. Nf3 (2. c3)) 2. Nf3 Nc6 ; a note [with brackets]
3. Bc4 Bc5 4. 0-0 Nf6 1/2-1/2`
  const { games, errors } = parsePgn(pgn)
  expect(errors).toEqual([])
  expect(games[0]?.game.moves.map(({ san }) => san)).toEqual([
    'e4',
    'e5',
    'Nf3',
    'Nc6',
    'Bc4',
    'Bc5',
    'O-O',
    'Nf6',
  ])
  expect(games[0]?.details.result).toBe('1/2-1/2')
})

it('splits files with several games and reports the ones it can’t read', () => {
  const file = `[White "A"]

1. e4 {a comment
[Not "a tag"]
} e5 1-0

[White "B"]

1. e4 e5 2. Ke3 *

[White "C"]
[Variant "Atomic"]

1. e4 e5 *
[White "D"]

1. d4 d5 0-1`
  expect(splitPgn(file)).toHaveLength(4)
  const { games, errors } = parsePgn(file)
  expect(games.map(({ details }) => details.white)).toEqual(['A', 'D'])
  expect(errors).toEqual([
    { index: 1, message: '“Ke3” isn’t a legal move at that point.' },
    { index: 2, message: 'Atomic games aren’t supported.' },
  ])
})

it('takes the result from the board when the game ends in checkmate', () => {
  expect(parsePgn('1. f3 e5 2. g4 Qh4# *').games[0]?.details.result).toBe('0-1')
})

it.each(['', 'hello world', '[White "A"]\n\n*'])('finds no games in %j', (text) => {
  expect(parsePgn(text).games).toEqual([])
})
