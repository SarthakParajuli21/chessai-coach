import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import rows from '@/content/data/puzzles.json'
import { findMotif, isMotif } from './motifs'
import { puzzleFromRow, type LibraryRow } from './puzzles'

const find = (fen: string, ...pv: string[]) => findMotif(fen, pv)

describe('findMotif', () => {
  it.each([
    ['fork', 'r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', ['d5c7', 'e8d7', 'c7a8']],
    ['pin', '4k3/8/8/4n3/8/8/P7/R5K1 w - - 0 1', ['a1e1', 'e8d7', 'e1e5']],
    ['skewer', '4q3/8/8/4k3/8/8/8/R5K1 w - - 0 1', ['a1e1', 'e5d6', 'e1e8']],
    ['hanging-piece', '4k3/8/8/4n3/8/8/8/4R1K1 w - - 0 1', ['e1e5']],
    ['back-rank-mate', '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', ['a1a8']],
    ['smothered-mate', '6rk/6pp/7N/8/8/8/8/6K1 w - - 0 1', ['h6f7']],
  ])('finds a %s in %s', (motif, fen, pv) => {
    expect(find(fen, ...pv)?.motif).toBe(motif)
  })

  it('names the opened attack, not the piece that moved', () => {
    const found = find('3qk3/8/8/8/3N4/8/8/3RK3 w - - 0 1', 'd4c6', 'd8d1', 'e1d1')
    expect(found?.motif).not.toBe('discovered-attack')
    const won = find('3qk3/8/8/8/3N4/8/8/3RK3 w - - 0 1', 'd4f5', 'e8f7', 'd1d8')
    expect(won).toMatchObject({
      motif: 'discovered-attack',
      attacker: { piece: 'r', square: 'd1' },
      targets: [{ piece: 'q', square: 'd8' }],
    })
  })

  it('claims nothing when the line wins none of the targets', () => {
    expect(find('r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', 'd5c7', 'e8d7')).toBeNull()
    expect(find(new Chess().fen(), 'e2e4', 'e7e5')).toBeNull()
  })

  it('agrees with how Lichess labels its puzzles', () => {
    const results = (rows as unknown as LibraryRow[]).map((row) => {
      const puzzle = puzzleFromRow(row)
      const found = findMotif(puzzle.fen, puzzle.solution)?.motif
      return !found ? 'silent' : puzzle.motifs.includes(found) ? 'agrees' : 'differs'
    })
    const share = (result: string) =>
      results.filter((value) => value === result).length / results.length
    // Staying silent is safe. Naming the wrong tactic would mislead.
    expect(share('differs')).toBeLessThan(0.07)
    expect(share('agrees')).toBeGreaterThan(0.6)
  })
})

it('has a playable library in which every label is known', () => {
  for (const row of rows as unknown as LibraryRow[]) {
    const puzzle = puzzleFromRow(row)
    expect(puzzle.motifs.every(isMotif)).toBe(true)
    expect(puzzle.solution.length % 2).toBe(1)
    const chess = new Chess(puzzle.fen)
    for (const uci of puzzle.solution) chess.move(uci)
    if (puzzle.motifs.some((motif) => motif.endsWith('mate'))) {
      expect(chess.isCheckmate()).toBe(true)
    }
  }
})
