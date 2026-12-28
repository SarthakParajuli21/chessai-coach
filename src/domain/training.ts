import type { Motif } from './motifs'

export type TrainingKind = 'tactics' | 'opening' | 'endgame'

/** One finished try at a puzzle, opening line or endgame. */
export interface Attempt {
  kind: TrainingKind
  /** Puzzle, opening line or endgame. */
  itemId: string
  motifs: Motif[]
  /** Solved first time, without hints. */
  clean: boolean
  /** Solved in the end, perhaps with a hint or after a wrong try. */
  solved: boolean
  /** Tactics rating afterwards, when the attempt counted towards it. */
  ratingAfter: number | null
  createdAt: number
}

/** A position that comes back after a while. */
export interface Card {
  /** `kind:itemId` */
  id: string
  kind: TrainingKind
  itemId: string
  box: number
  due: number
}

const DAY = 24 * 60 * 60 * 1000
/** Days until an item returns, longer after each success. */
const intervals = [1, 3, 7, 21]

/**
 * Schedules an item after an attempt. A clean success moves it on; anything else starts it over.
 * Null means it is learned, or never needed repeating.
 */
export function nextCard(
  card: Card | undefined,
  attempt: Pick<Attempt, 'kind' | 'itemId' | 'clean'>,
  now: number,
): Card | null {
  const { kind, itemId, clean } = attempt
  // Puzzles solved straight away don't come back. Openings and endgames are worth repeating.
  if (!card && clean && kind === 'tactics') return null
  const box = clean ? (card ? card.box + 1 : 1) : 0
  const days = intervals[box]
  if (days === undefined) return null
  return { id: `${kind}:${itemId}`, kind, itemId, box, due: now + days * DAY }
}

export const STARTING_RATING = 1000

/** Elo update, quicker while there is little to go on. */
export function nextRating(rating: number, puzzle: number, score: 0 | 0.5 | 1, rated: number) {
  const expected = 1 / (1 + 10 ** ((puzzle - rating) / 400))
  const step = rated < 20 ? 48 : 20
  return Math.round(Math.max(400, rating + step * (score - expected)))
}

/** Midnight on the Monday of the week containing `time`, in local time. */
export function weekStart(time: number): number {
  const date = new Date(time)
  date.setHours(0, 0, 0, 0)
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7))
  return date.getTime()
}

/** Local time, so weeks stay whole when the clocks change. */
export function addWeeks(start: number, weeks: number): number {
  const date = new Date(start)
  date.setDate(date.getDate() + weeks * 7)
  return date.getTime()
}
