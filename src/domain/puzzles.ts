import { Chess, type Color } from 'chess.js'
import { materialGain } from './coaching'
import { winChanceFor, type EngineLine } from './evaluation'
import { fenAt, type Game } from './game'
import { findMotif, type Motif } from './motifs'
import type { PositionEval, ReviewedMove } from './review'

/** A position to solve, whether it comes from the user's games or the puzzle library. */
export interface Puzzle {
  id: string
  /** The solver is to move here. */
  fen: string
  /** The move that led here, shown on the board. */
  lead: { from: string; to: string } | null
  /** The solver's moves and the replies to them, in UCI notation. Always ends on a solver's move. */
  solution: string[]
  motifs: Motif[]
  /** Null for positions from the user's games, which nobody has rated. */
  rating: number | null
  /** Where it happened, for positions from the user's games. */
  origin: { gameId: string; ply: number; kind: PuzzleKind } | null
}

/** A chance the user missed, or the punishment they allowed. */
type PuzzleKind = 'missed' | 'allowed'

const CLEAR_GAP = 20
const MAX_MATE = 4

/** True when one move is so much better than the rest that a puzzle has a single answer. */
export function hasOneAnswer(lines: EngineLine[], color: Color): boolean {
  const [best, second] = lines
  if (!best || !second) return false
  const mates = ({ score }: EngineLine) => score.kind === 'mate' && score.winner === color
  if (mates(best))
    return best.score.kind === 'mate' && best.score.moves <= MAX_MATE && !mates(second)
  return winChanceFor(best.score, color) - winChanceFor(second.score, color) >= CLEAR_GAP
}

/**
 * Finds tactical positions in a reviewed game that make fair puzzles: something concrete to win,
 * one clear answer, and the player got it wrong or let the opponent have it.
 */
export function puzzleCandidates(
  gameId: string,
  game: Game,
  evals: PositionEval[],
  moves: ReviewedMove[],
  playerColor: Color,
): Puzzle[] {
  return game.moves.flatMap((played, index) => {
    const fen = fenAt(game, index)
    const lines = evals[index]?.lines ?? []
    const best = lines[0]
    const color = played.color
    const lastMove = game.moves[index - 1]
    const isWrong = (move: ReviewedMove | undefined) =>
      move?.quality === 'mistake' || move?.quality === 'blunder'
    const kind: PuzzleKind | null =
      color === playerColor
        ? isWrong(moves[index]) || missedMate(moves[index])
          ? 'missed'
          : null
        : isWrong(moves[index - 1])
          ? 'allowed'
          : null
    const first = best?.pv[0]
    if (!kind || !best || !first || !hasOneAnswer(lines, color)) return []

    const mates = best.score.kind === 'mate'
    if (!mates && materialGain(fen, best.pv, color) < 2) return []
    // Taking back is too obvious to be a puzzle.
    if (!mates && lastMove?.captured && lastMove.to === first.slice(2, 4)) return []
    const motif = findMotif(fen, best.pv)?.motif
    return [
      {
        id: `${gameId}:${String(index)}`,
        fen,
        lead: lastMove ? { from: lastMove.from, to: lastMove.to } : null,
        solution: [first],
        motifs: motif ? [motif] : mates ? ['mate' as const] : [],
        rating: null,
        origin: { gameId, ply: index + 1, kind },
      },
    ]
  })
}

const missedMate = (move: ReviewedMove | undefined) => move?.explanation.theme === 'missed-mate'

type Search = (fen: string) => Promise<EngineLine[]>

const MAX_SOLVER_MOVES = 4

/** Adds follow-up moves for as long as each of them is the only good one. */
export async function extendSolution(puzzle: Puzzle, search: Search): Promise<Puzzle> {
  const chess = new Chess(puzzle.fen)
  const solver = chess.turn()
  const solution = [...puzzle.solution]
  for (const uci of solution) chess.move(uci)
  while (solution.length < MAX_SOLVER_MOVES * 2 - 1 && !chess.isGameOver()) {
    const reply = (await search(chess.fen()))[0]?.pv[0]
    if (!reply) break
    chess.move(reply)
    if (chess.isGameOver()) break
    const lines = await search(chess.fen())
    const next = lines[0]?.pv[0]
    if (!next || !hasOneAnswer(lines, solver)) break
    chess.move(next)
    solution.push(reply, next)
  }
  return { ...puzzle, solution }
}

/** The library's rows: id, position before the opponent's move, moves, rating, motifs. */
export type LibraryRow = [string, string, string, number, string]

export function puzzleFromRow([id, fen, line, rating, themes]: LibraryRow): Puzzle {
  const [lead = '', ...solution] = line.split(' ')
  const chess = new Chess(fen)
  const { from, to } = chess.move(lead)
  return {
    id,
    fen: chess.fen(),
    lead: { from, to },
    solution,
    motifs: themes.split(' ') as Motif[],
    rating,
    origin: null,
  }
}

export const difficulties = { easy: -200, normal: 0, hard: 200 } as const
export type Difficulty = keyof typeof difficulties

/** Picks an unseen puzzle close to the wanted rating. `random` is between 0 and 1. */
export function pickRow(
  rows: LibraryRow[],
  wanted: { motif: Motif | null; rating: number; seen: ReadonlySet<string> },
  random: number,
): LibraryRow | null {
  const nearest = rows
    .filter(
      ([id, , , , themes]) =>
        !wanted.seen.has(id) && (!wanted.motif || themes.split(' ').includes(wanted.motif)),
    )
    .sort((a, b) => Math.abs(a[3] - wanted.rating) - Math.abs(b[3] - wanted.rating))
    .slice(0, 8)
  return nearest[Math.floor(random * nearest.length)] ?? null
}

/** A move is right when it is the expected one, or when it is checkmate anyway. */
export function isRightMove(fen: string, expected: string, uci: string): boolean {
  if (uci === expected) return true
  const chess = new Chess(fen)
  try {
    chess.move(uci)
  } catch {
    return false
  }
  return chess.isCheckmate()
}
