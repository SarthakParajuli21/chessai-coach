import { Chess, type Color } from 'chess.js'
import type { CoachLevel } from './coachLevel'
import {
  explainGoodMove,
  explainMistake,
  lineToSan,
  phaseOf,
  type Explanation,
  type MoveContext,
  type Phase,
  type Theme,
} from './coaching'
import { winChanceFor, type EngineLine, type Score } from './evaluation'
import { fenAt, moveNumber, type Game } from './game'

const qualities = [
  'best',
  'excellent',
  'good',
  'forced',
  'inaccuracy',
  'mistake',
  'blunder',
] as const
export type Quality = (typeof qualities)[number]

/** What the engine found in one position of the game. */
export interface PositionEval {
  score: Score
  /** Best lines, empty when the game is over in this position. */
  lines: EngineLine[]
}

export interface ReviewedMove {
  /** Index of the position after this move, starting from 1. */
  ply: number
  san: string
  color: Color
  quality: Quality
  /** The mover was winning and no longer is. Can accompany any mistake. */
  missedWin: boolean
  /** The best move, when every other one was clearly worse. */
  onlyMove: boolean
  phase: Phase
  /** Percentage points of winning chance the move gave away. */
  loss: number
  accuracy: number
  explanation: Explanation
  /** The engine's preferred line, when it differs from the move played. */
  better: string[] | null
}

const WINNING = 80
const NO_LONGER_WINNING = 60

/** Thresholds match the ones Lichess uses for its game reports. */
export function qualityFromLoss(loss: number): Quality {
  if (loss >= 15) return 'blunder'
  if (loss >= 10) return 'mistake'
  if (loss >= 5) return 'inaccuracy'
  return loss < 2 ? 'excellent' : 'good'
}

/** Lichess's published accuracy curve: 100 for a perfect move, falling quickly as moves cost more. */
export const accuracyFromLoss = (loss: number) =>
  Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669))

export function reviewGame(
  game: Game,
  evals: PositionEval[],
  level: CoachLevel = 'intermediate',
): ReviewedMove[] {
  if (evals.length !== game.moves.length + 1) {
    throw new Error('A review needs one evaluation for every position')
  }
  return game.moves.map((_, index) => reviewMove(game, evals, index, level))
}

/** Reviews one move. The verdict is the same at every level; only the wording changes. */
export function reviewMove(
  game: Game,
  evals: PositionEval[],
  index: number,
  level: CoachLevel,
): ReviewedMove {
  const move = game.moves[index]
  if (!move) throw new Error('No such move')
  const before = evals[index]
  const after = evals[index + 1]
  if (!before || !after) throw new Error('Missing evaluation')
  const fenBefore = fenAt(game, index)
  const best = before.lines[0]
  const second = before.lines[1]
  const isBest = best?.pv[0] === move.uci

  // The two positions are searched separately, so the best move can look slightly worse a ply later.
  const rawLoss = winChanceFor(before.score, move.color) - winChanceFor(after.score, move.color)
  const loss = isBest ? 0 : Math.max(0, rawLoss)

  const forced = new Chess(fenBefore).moves().length === 1
  let quality: Quality = forced ? 'forced' : isBest ? 'best' : qualityFromLoss(loss)

  const hadQuickMate =
    before.score.kind === 'mate' && before.score.winner === move.color && before.score.moves <= 3
  const keptMate = after.score.kind === 'mate' && after.score.winner === move.color
  if (!isBest && !forced && hadQuickMate && !keptMate && loss < 5) quality = 'inaccuracy'

  const context: MoveContext = {
    fenBefore,
    uci: move.uci,
    moveNumber: moveNumber(game.startFen, index).number,
    before: before.lines,
    after: after.lines[0] ?? null,
  }
  const isMistake = isMistakeQuality(quality)
  const isOnlyMove =
    isBest &&
    second !== undefined &&
    winChanceFor(before.score, move.color) - winChanceFor(second.score, move.color) >= 15
  const explanation = forced
    ? { theme: null, motif: null, basis: null, text: 'This was the only legal move.', tip: null }
    : isMistake
      ? explainMistake(context, level)
      : explainGoodMove(context, isBest, isOnlyMove, level)

  return {
    ply: index + 1,
    san: move.san,
    color: move.color,
    quality,
    missedWin:
      isMistake &&
      winChanceFor(before.score, move.color) >= WINNING &&
      winChanceFor(after.score, move.color) < NO_LONGER_WINNING,
    onlyMove: isOnlyMove && !forced,
    phase: phaseOf(fenBefore, context.moveNumber),
    loss,
    accuracy: accuracyFromLoss(loss),
    explanation,
    better: !isBest && best ? lineToSan(fenBefore, best.pv, 6) : null,
  }
}

export const isMistakeQuality = (quality: Quality) =>
  quality === 'inaccuracy' || quality === 'mistake' || quality === 'blunder'

export interface SideSummary {
  moves: number
  /** Null when the side made no moves. */
  accuracy: number | null
  counts: Record<Quality, number>
  missedWins: number
  onlyMoves: number
}

export function summarize(moves: ReviewedMove[], color: Color): SideSummary {
  const own = moves.filter((move) => move.color === color)
  const counts = Object.fromEntries(
    qualities.map((quality) => [quality, own.filter((move) => move.quality === quality).length]),
  ) as Record<Quality, number>
  return {
    moves: own.length,
    accuracy: own.length
      ? own.reduce((total, { accuracy }) => total + accuracy, 0) / own.length
      : null,
    counts,
    missedWins: own.filter((move) => move.missedWin).length,
    onlyMoves: own.filter((move) => move.onlyMove).length,
  }
}

export interface Weakness {
  theme: Theme
  count: number
  games: number
  /** Total winning chance given away, in percentage points. */
  cost: number
  /** The costliest example. */
  example: { gameId: string; ply: number; san: string }
}

/** Groups one player's mistakes by cause across games, most costly first. */
export function findWeaknesses(
  reviews: { gameId: string; playerColor: Color; moves: ReviewedMove[] }[],
): Weakness[] {
  const found = new Map<Theme, Weakness & { worst: number; gameIds: Set<string> }>()
  for (const { gameId, playerColor, moves } of reviews) {
    for (const { color, quality, explanation, loss, ply, san } of moves) {
      const { theme } = explanation
      if (color !== playerColor || !theme || !isMistakeQuality(quality)) continue
      const entry = found.get(theme) ?? {
        theme,
        count: 0,
        games: 0,
        cost: 0,
        example: { gameId, ply, san },
        worst: -1,
        gameIds: new Set<string>(),
      }
      entry.count += 1
      entry.cost += loss
      entry.gameIds.add(gameId)
      if (loss > entry.worst) {
        entry.worst = loss
        entry.example = { gameId, ply, san }
      }
      found.set(theme, entry)
    }
  }
  return [...found.values()]
    .map(({ theme, count, cost, example, gameIds }) => ({
      theme,
      count,
      cost,
      example,
      games: gameIds.size,
    }))
    .sort((a, b) => b.cost - a.cost)
}

/** Accuracy in each part of the game. Null where the side made no moves. */
export function phaseAccuracy(moves: ReviewedMove[], color: Color): Record<Phase, number | null> {
  const of = (phase: Phase) =>
    summarize(
      moves.filter((move) => move.phase === phase),
      color,
    ).accuracy
  return { opening: of('opening'), middlegame: of('middlegame'), endgame: of('endgame') }
}

/** Moves about as good as the best one that weren't played, from the engine's stored lines. */
export function alternatives(
  before: PositionEval | undefined,
  fen: string,
  { color, san }: Pick<ReviewedMove, 'color' | 'san'>,
): string[] {
  const [best, ...others] = before?.lines ?? []
  if (!best) return []
  const top = winChanceFor(best.score, color)
  return others
    .filter(({ score }) => top - winChanceFor(score, color) < 5)
    .flatMap(({ pv }) => lineToSan(fen, pv, 1))
    .filter((move) => move !== san)
}
