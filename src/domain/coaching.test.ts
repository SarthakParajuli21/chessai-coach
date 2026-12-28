import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import {
  explainGoodMove,
  explainMistake,
  explainRecommendation,
  lineToSan,
  materialGain,
} from './coaching'
import { forkTargets } from './motifs'
import type { EngineLine, Score } from './evaluation'
import { START_FEN } from './position'

const line = (score: number | Score, ...pv: string[]): EngineLine => ({
  score: typeof score === 'number' ? { kind: 'cp', cp: score } : score,
  depth: 12,
  pv,
})

describe('materialGain', () => {
  it('counts a finished exchange, not its first capture', () => {
    // Rook takes a defended pawn and is taken back.
    const fen = '3r2k1/8/3p4/8/8/8/8/3R2K1 w - - 0 1'
    expect(materialGain(fen, ['d1d6', 'd8d6'], 'w')).toBe(-4)
    expect(materialGain(fen, ['d1d6', 'd8d6'], 'b')).toBe(4)
  })
  it('counts material won by a line that ends in check', () => {
    // The knight takes the rook with check, and the line stops there.
    const fen = '4k3/8/3r4/8/2N5/8/8/4K3 w - - 0 1'
    expect(materialGain(fen, ['c4d6'], 'w')).toBe(5)
    expect(materialGain(fen, ['c4d6'], 'b')).toBe(-5)
    // The same, when the engine's next move can't be read.
    expect(materialGain(fen, ['c4d6', 'a1a1'], 'w')).toBe(5)
  })
  it('waits for the answer to a check in the middle of a line', () => {
    const fen = '4k3/4r3/3p4/8/2N5/8/8/4K3 b - - 0 1'
    // After Kf1 the check has cost nothing.
    expect(materialGain(fen, ['d6d5', 'c4e3', 'd5d4', 'e1d2', 'd4e3'], 'b')).toBe(3)
  })
  it('stops at moves that don’t fit the position', () => {
    expect(materialGain(START_FEN, ['e2e4', 'e2e4'], 'w')).toBe(0)
    expect(lineToSan(START_FEN, ['e2e4', 'e2e4'])).toEqual(['e4'])
  })
})

it('finds what a knight forks, ignoring defended pieces of equal value', () => {
  const chess = new Chess('r3k3/2N5/8/8/8/8/8/4K3 b - - 0 1')
  expect(
    forkTargets(chess, 'c7')
      .map(({ square }) => square)
      .sort(),
  ).toEqual(['a8', 'e8'])
  const defended = new Chess('4k3/8/1p6/2n5/4N3/8/8/4K3 w - - 0 1')
  expect(forkTargets(defended, 'e4')).toEqual([])
})

describe('explainMistake', () => {
  const base = { moveNumber: 15 }

  it('explains walking into mate', () => {
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2'
    const result = explainMistake({
      ...base,
      fenBefore: fen,
      uci: 'g2g4',
      before: [line(-20, 'e2e4')],
      after: line({ kind: 'mate', moves: 1, winner: 'b' }, 'd8h4'),
    })
    expect(result).toMatchObject({
      theme: 'allowed-mate',
      text: 'This allows Qh4#, which is checkmate.',
    })
  })

  it('explains a missed mate', () => {
    const result = explainMistake({
      ...base,
      fenBefore: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1',
      uci: 'a1a2',
      before: [line({ kind: 'mate', moves: 1, winner: 'w' }, 'a1a8')],
      after: line(500, 'g7g6'),
    })
    expect(result).toMatchObject({
      theme: 'missed-mate',
      text: 'You had checkmate with Ra8#. The pattern is a back-rank mate.',
    })
  })

  it('explains an undefended piece', () => {
    const result = explainMistake({
      ...base,
      fenBefore: '3rk3/8/8/8/8/5N2/8/4K3 w - - 0 1',
      uci: 'f3d4',
      before: [line(-200, 'f3e5')],
      after: line(-600, 'd8d4'),
    })
    expect(result.theme).toBe('hanging-piece')
    expect(result.text).toBe(
      'Nd4 puts your knight on a square where it can be taken. Nothing defends it, so Rxd4 wins it.',
    )
  })

  it('looks past a pawn when it opens the way to a rook', () => {
    const result = explainMistake({
      ...base,
      fenBefore: 'r1b1kbnr/pppp1ppp/8/4N1q1/2BnP3/8/PPPP1PPP/RNBQK2R w KQkq - 1 5',
      uci: 'e5f7',
      before: [line(100, 'e1g1')],
      after: line(-500, 'g5g2', 'h1f1', 'g2e4', 'd1e2', 'd4e2', 'd2d3', 'e4e7'),
    })
    expect(result.theme).toBe('lost-material')
    expect(result.text).toMatch(/^After Qxg2, Black wins/)
  })

  it('explains a fork and names both targets', () => {
    // Black's king step allows Nc7+, hitting the king and the rook on a8.
    const result = explainMistake({
      ...base,
      fenBefore: 'r2k4/8/8/3N4/8/8/8/4K3 b - - 0 1',
      uci: 'd8e8',
      before: [line(0, 'd8d7')],
      after: line(500, 'd5c7', 'e8d7', 'c7a8'),
    })
    expect(result.theme).toBe('fork')
    expect(result.text).toContain('Nc7+')
    expect(result.text).toContain('rook on a8')
    expect(result.text).toContain('king')
  })

  it('explains a missed capture', () => {
    const result = explainMistake({
      ...base,
      fenBefore: '4k3/8/8/3q4/8/4N3/8/4K3 w - - 0 1',
      uci: 'e1e2',
      before: [line(300, 'e3d5')],
      after: line(-800, 'd5a2'),
    })
    expect(result.theme).toBe('missed-material')
    expect(result.text).toContain('Nxd5 would have taken the queen on d5')
  })

  it('doesn’t claim a tactic when no material changes hands', () => {
    const result = explainMistake({
      fenBefore: START_FEN,
      uci: 'a2a4',
      moveNumber: 1,
      before: [line(30, 'e2e4')],
      after: line(-30, 'e7e5'),
    })
    expect(result).toMatchObject({ theme: 'opening' })
    expect(result.text).toContain('e4 was better')
  })

  it('doesn’t blame a move for material that was already lost', () => {
    const fen = '3rk3/8/8/8/3N4/8/8/4K3 w - - 0 1'
    const result = explainMistake({
      ...base,
      fenBefore: fen,
      uci: 'e1f1',
      before: [line(-500, 'e1e2', 'd8d4')],
      after: line(-650, 'd8d4'),
    })
    expect(['hanging-piece', 'fork', 'lost-material']).not.toContain(result.theme)
  })
})

it('describes good moves by what they do', () => {
  const describeMove = (fenBefore: string, uci: string) =>
    explainGoodMove({ fenBefore, uci, moveNumber: 1, before: [], after: null }, true, false).text
  expect(describeMove(START_FEN, 'g1f3')).toContain('brings a knight into play')
  expect(describeMove('4k3/8/8/8/8/8/8/4K2R w K - 0 1', 'e1g1')).toContain('Castling')
  expect(describeMove('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 'a1a8')).toContain('Checkmate')
})

describe('coaching levels', () => {
  const lines = (cp: number, ...pv: string[]) => [
    { score: { kind: 'cp' as const, cp }, depth: 12, pv },
  ]
  // The black rook leaves c7 to a knight fork.
  const forked = {
    fenBefore: 'r3k3/7p/8/3N4/8/8/8/4K3 b q - 0 20',
    uci: 'h7h6',
    moveNumber: 20,
    before: lines(300, 'e8d7', 'e1e2'),
    after: lines(900, 'd5c7', 'e8d7', 'c7a8')[0] ?? null,
  }

  it('give the same verdict in different words', () => {
    const [beginner, intermediate, advanced] = (
      ['beginner', 'intermediate', 'advanced'] as const
    ).map((level) => explainMistake(forked, level))
    for (const result of [beginner, intermediate, advanced]) {
      expect(result).toMatchObject({ theme: 'fork', motif: 'fork' })
    }
    expect(beginner?.text).toBe(
      'This allows Nc7+ (knight to c7). That’s a fork: one knight attacks your rook on a8 and king at the same time, and only one can be saved.',
    )
    expect(intermediate?.text).toContain('It’s a fork: one knight attacks your rook on a8 and king')
    expect(advanced?.text).toContain('Line: Nc7+ Kd7 Nxa8.')
    expect(new Set([beginner?.tip, intermediate?.tip, advanced?.tip]).size).toBe(3)
  })

  it('explain a recommendation from the board', () => {
    const fen = 'r3k3/7p/8/3N4/8/8/8/4K3 w q - 0 20'
    const pv = lines(900, 'd5c7', 'e8d7', 'c7a8')
    expect(explainRecommendation(fen, pv, 'intermediate')).toBe(
      'Nc7+ is the engine’s choice. It wins about a rook’s worth of material. It’s a fork: one knight attacks the enemy rook on a8 and king at once. It gives check.',
    )
    expect(explainRecommendation(fen, pv, 'advanced')).toContain('It expects Nc7+ Kd7 Nxa8.')
    const mate = [
      { score: { kind: 'mate' as const, moves: 1, winner: 'w' as const }, depth: 5, pv: ['a1a8'] },
    ]
    expect(explainRecommendation('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', mate, 'beginner')).toMatch(
      /^Ra8# \(rook to a8\) is checkmate\. The pattern is called a back-rank mate/,
    )
  })

  it('claim no reason when nothing on the board shows one', () => {
    expect(
      explainRecommendation('4k3/8/8/8/8/8/8/4K2R w - - 0 1', lines(500, 'e1e2'), 'intermediate'),
    ).toBe('Ke2 improves the position without a direct threat. The engine expects Ke2.')
  })
})

it('mentions a lost pawn, and undeveloped pieces only when there are some', () => {
  const line = (cp: number, ...pv: string[]) => ({
    score: { kind: 'cp' as const, cp },
    depth: 12,
    pv,
  })
  const pawn = explainMistake({
    fenBefore: '4k3/pp3ppp/8/3p4/8/2N5/PPP2PPP/R2QKB1R w KQ - 0 20',
    uci: 'a2a3',
    moveNumber: 20,
    before: [line(300, 'd1d5')],
    after: line(150, 'd5d4'),
  })
  expect(pawn.text).toContain('Compared with the best move, this costs about a pawn.')
  expect(pawn.text).not.toContain('no single capture')

  const queen = (home: string) =>
    explainMistake({
      fenBefore: `rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/${home} w - - 0 8`.replace(
        'PPPPPPPP',
        'PPP2PPP',
      ),
      uci: 'd1d3',
      moveNumber: 8,
      before: [line(30, 'a2a3')],
      after: line(-40, 'a7a6'),
    }).text
  expect(queen('RNBQKBNR')).toContain('other pieces are still undeveloped')
  expect(queen('R2QK2R')).not.toContain('undeveloped')
})
