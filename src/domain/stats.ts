import type { Color } from 'chess.js'
import type { Phase } from './coaching'
import { motifs, type Motif } from './motifs'
import { familyOf, scoreOf } from './openings'
import { isMistakeQuality, summarize, type ReviewedMove } from './review'
import { addWeeks, weekStart, type Attempt, type TrainingKind } from './training'

/** A reviewed game in which the user's side is known. */
export interface OwnReview {
  gameId: string
  playerColor: Color
  opponent: string
  /** When it was played, as far as is known. */
  playedAt: number
  result: string
  opening: string | null
  /** Position before each move, then the final one. */
  fens: string[]
  moves: ReviewedMove[]
}

export interface GamePoint {
  gameId: string
  opponent: string
  playedAt: number
  accuracy: number
  inaccuracies: number
  mistakes: number
  blunders: number
}

/** One point for each game, oldest first. */
export function gamePoints(reviews: OwnReview[]): GamePoint[] {
  return reviews
    .flatMap(({ gameId, opponent, playedAt, moves, playerColor }) => {
      const { accuracy, counts } = summarize(moves, playerColor)
      return accuracy === null
        ? []
        : [
            {
              gameId,
              opponent,
              playedAt,
              accuracy,
              inaccuracies: counts.inaccuracy,
              mistakes: counts.mistake,
              blunders: counts.blunder,
            },
          ]
    })
    .sort((a, b) => a.playedAt - b.playedAt)
}

export const average = (values: number[]) =>
  values.length ? values.reduce((total, value) => total + value, 0) / values.length : null

/** Average of the newest `size` games against the same number before them. Null without enough. */
export function recentChange(points: GamePoint[], pick: (point: GamePoint) => number, size = 5) {
  if (points.length < size * 2) return null
  const recent = average(points.slice(-size).map(pick)) ?? 0
  const earlier = average(points.slice(-size * 2, -size).map(pick)) ?? 0
  return { recent, earlier }
}

export interface OpeningRecord {
  family: string
  color: Color
  games: number
  /** Points scored, counting a draw as half, over games with a result. */
  score: number | null
  /** Winning chance given away per game in the first ten moves, in percentage points. */
  loss: number
}

/** Openings by the winning chance they cost over all games, worst first. */
export function openingRecords(reviews: OwnReview[]): OpeningRecord[] {
  const groups = new Map<string, OwnReview[]>()
  for (const review of reviews) {
    if (!review.opening) continue
    const key = `${review.playerColor}${familyOf(review.opening)}`
    groups.set(key, [...(groups.get(key) ?? []), review])
  }
  return [...groups]
    .map(([key, group]) => {
      const color = key.charAt(0) as Color
      const scores = group.flatMap(({ result }) => scoreOf(result, color) ?? [])
      const losses = group.map(({ moves }) =>
        moves
          .filter((move) => move.color === color && move.phase === 'opening')
          .reduce((total, { loss }) => total + loss, 0),
      )
      return {
        family: key.slice(1),
        color,
        games: group.length,
        score: average(scores),
        loss: average(losses) ?? 0,
      }
    })
    .sort((a, b) => b.loss * b.games - a.loss * a.games)
}

export interface MotifRecord {
  motif: Motif
  /** Chances to use it that the user passed up. */
  missed: number
  /** Times the opponent got the chance. */
  allowed: number
  tried: number
  clean: number
}

const missedThemes = new Set(['missed-mate', 'missed-material'])

export function motifRecords(reviews: OwnReview[], attempts: Attempt[]): MotifRecord[] {
  const mistakes = reviews.flatMap(({ moves, playerColor }) =>
    moves.filter((move) => move.color === playerColor && isMistakeQuality(move.quality)),
  )
  return motifs
    .map((motif) => {
      const seen = mistakes.filter(({ explanation }) => explanation.motif === motif)
      const missed = seen.filter(({ explanation }) => missedThemes.has(explanation.theme ?? ''))
      const tries = attempts.filter(
        (attempt) => attempt.kind === 'tactics' && attempt.motifs.includes(motif),
      )
      return {
        motif,
        missed: missed.length,
        allowed: seen.length - missed.length,
        tried: tries.length,
        clean: tries.filter(({ clean }) => clean).length,
      }
    })
    .filter(({ missed, allowed, tried }) => missed + allowed + tried > 0)
    .sort((a, b) => b.missed + b.allowed - (a.missed + a.allowed) || b.tried - a.tried)
}

/** Winning chance given away in each phase, per game that reached it. */
export function phaseLosses(reviews: OwnReview[]): { phase: Phase; games: number; loss: number }[] {
  return (['opening', 'middlegame', 'endgame'] as const).flatMap((phase) => {
    const losses = reviews.flatMap(({ moves, playerColor }) => {
      const own = moves.filter((move) => move.color === playerColor && move.phase === phase)
      return own.length ? [own.reduce((total, { loss }) => total + loss, 0)] : []
    })
    return losses.length ? [{ phase, games: losses.length, loss: average(losses) ?? 0 }] : []
  })
}

export type TrainingWeek = { start: number } & Record<TrainingKind, number>

/** Attempts in each of the last `count` weeks, oldest first, including weeks without any. */
export function trainingWeeks(attempts: Attempt[], now: number, count = 8): TrainingWeek[] {
  const current = weekStart(now)
  return Array.from({ length: count }, (_, index) => {
    const start = addWeeks(current, index - count + 1)
    const end = addWeeks(start, 1)
    const within = attempts.filter(({ createdAt }) => createdAt >= start && createdAt < end)
    const total = (kind: TrainingKind) => within.filter((attempt) => attempt.kind === kind).length
    return {
      start,
      tactics: total('tactics'),
      opening: total('opening'),
      endgame: total('endgame'),
    }
  })
}

export interface RatingEstimate {
  /** Null until there is enough to go on. */
  rating: number | null
  count: number
  needed: number
}

export function tacticsRating(attempts: Attempt[]): RatingEstimate {
  const rated = attempts
    .filter(({ ratingAfter }) => ratingAfter !== null)
    .sort((a, b) => a.createdAt - b.createdAt)
  const needed = 10
  return {
    rating: rated.length >= needed ? (rated.at(-1)?.ratingAfter ?? null) : null,
    count: rated.length,
    needed,
  }
}

/** Performance over the last twenty games: the opponents' average, plus 400 × (wins − losses) ÷ games. */
export function playingRating(
  games: { opponentRating: number; score: 0 | 0.5 | 1 }[],
): RatingEstimate {
  const recent = games.slice(-20)
  const needed = 5
  const opponents = average(recent.map(({ opponentRating }) => opponentRating)) ?? 0
  const balance = average(recent.map(({ score }) => score * 2 - 1)) ?? 0
  return {
    rating: recent.length >= needed ? Math.round((opponents + 400 * balance) / 10) * 10 : null,
    count: recent.length,
    needed,
  }
}

export interface Results {
  games: number
  wins: number
  draws: number
  losses: number
}

/** Results of all saved games in which the user's side is known. */
export function gameResults(games: { playerColor: Color | null; result: string }[]): Results {
  const scores = games.flatMap(({ playerColor, result }) =>
    playerColor ? [scoreOf(result, playerColor)] : [],
  )
  const count = (score: number) => scores.filter((value) => value === score).length
  return { games: scores.length, wins: count(1), draws: count(0.5), losses: count(0) }
}

export type EndingType = 'pawns' | 'rooks' | 'queens' | 'minor' | 'mixed'

/** Classifies an endgame by the pieces left besides kings and pawns. */
export function endingType(fen: string): EndingType {
  const pieces = new Set((fen.split(' ')[0] ?? '').toLowerCase().match(/[qrbn]/g) ?? [])
  if (pieces.size === 0) return 'pawns'
  if (pieces.has('q') || pieces.has('r')) {
    if (pieces.size > 1) return 'mixed'
    return pieces.has('q') ? 'queens' : 'rooks'
  }
  return 'minor'
}

export interface EndingRecord {
  type: EndingType
  games: number
  /** Winning chance given away per game that had such an ending. */
  loss: number
}

export function endingRecords(reviews: OwnReview[]): EndingRecord[] {
  const totals = new Map<EndingType, number[]>()
  for (const { moves, playerColor, fens } of reviews) {
    const perGame = new Map<EndingType, number>()
    for (const move of moves) {
      const fen = fens[move.ply - 1]
      if (move.phase !== 'endgame' || move.color !== playerColor || !fen) continue
      const type = endingType(fen)
      perGame.set(type, (perGame.get(type) ?? 0) + move.loss)
    }
    for (const [type, loss] of perGame) totals.set(type, [...(totals.get(type) ?? []), loss])
  }
  return [...totals]
    .map(([type, losses]) => ({ type, games: losses.length, loss: average(losses) ?? 0 }))
    .sort((a, b) => b.loss * b.games - a.loss * a.games)
}

export interface RatingPoint {
  n: number
  rating: number
  createdAt: number
}

/** The tactics rating after each rated puzzle, oldest first. */
export const ratingHistory = (attempts: Attempt[]): RatingPoint[] =>
  attempts
    .filter(({ ratingAfter }) => ratingAfter !== null)
    .sort((a, b) => a.createdAt - b.createdAt)
    .map(({ ratingAfter, createdAt }, index) => ({
      n: index + 1,
      rating: ratingAfter ?? 0,
      createdAt,
    }))

export interface Activity {
  /** Local midnight. */
  day: number
  games: number
  reviews: number
  tactics: number
  opening: number
  endgame: number
}

/** What was done on each of the latest active days, newest first. */
export function recentActivity(
  games: number[],
  reviews: number[],
  attempts: Pick<Attempt, 'kind' | 'createdAt'>[],
  limit = 7,
): Activity[] {
  const days = new Map<number, Activity>()
  const count = (time: number, what: keyof Omit<Activity, 'day'>) => {
    const day = new Date(time).setHours(0, 0, 0, 0)
    const entry = days.get(day) ?? { day, games: 0, reviews: 0, tactics: 0, opening: 0, endgame: 0 }
    entry[what] += 1
    days.set(day, entry)
  }
  for (const time of games) count(time, 'games')
  for (const time of reviews) count(time, 'reviews')
  for (const { kind, createdAt } of attempts) count(createdAt, kind)
  return [...days.values()].sort((a, b) => b.day - a.day).slice(0, limit)
}
