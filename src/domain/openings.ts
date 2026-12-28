import { Chess } from 'chess.js'
import type { GameMove } from './game'

/** Opening names by position: the first four fields of the FEN. */
export type OpeningNames = Record<string, [eco: string, name: string]>

export const positionKey = (fen: string) => fen.split(' ').slice(0, 4).join(' ')

/** The most specific named position the game went through, or null. */
export function openingOf(moves: Pick<GameMove, 'fen'>[], names: OpeningNames): string | null {
  for (const { fen } of moves.slice(0, 40).reverse()) {
    const found = names[positionKey(fen)]
    if (found) return found[1]
  }
  return null
}

/** "Italian Game: Two Knights Defense" belongs to the family "Italian Game". */
export const familyOf = (name: string) =>
  // One system that the list files under several first moves.
  name.includes('London System') ? 'London System' : (name.split(':')[0] ?? name)

export interface Repertoire {
  id: string
  family: string
  title: string
  side: 'w' | 'b'
  level: number
  idea: string
  lines: { name: string; moves: string }[]
}

/** The line's moves in UCI notation. */
export function lineMoves(moves: string): string[] {
  const chess = new Chess()
  return moves.split(' ').map((san) => chess.move(san).lan)
}

export const lineId = (opening: Pick<Repertoire, 'id'>, index: number) =>
  `${opening.id}:${String(index)}`

/** For the answers to typical mistakes, numbered within their opening. */
export const mistakeId = (opening: Pick<Repertoire, 'id'>, index: number) =>
  `${opening.id}:mistake:${String(index)}`

export interface Continuation {
  san: string
  uci: string
  fen: string
  /** Named opening reached by this move, if it has a name of its own. */
  name: string | null
  /** Named variations that lie on or beyond this position. */
  variations: number
}

/** Number of named variations on or beyond each position in the openings list. */
export type OpeningTree = Record<string, number>

/** Moves the openings list knows in a position, those leading to most variations first. */
export function continuations(fen: string, names: OpeningNames, tree: OpeningTree): Continuation[] {
  return new Chess(fen)
    .moves({ verbose: true })
    .flatMap(({ san, lan, after }) => {
      const key = positionKey(after)
      const variations = tree[key]
      return variations
        ? [{ san, uci: lan, fen: after, name: names[key]?.[1] ?? null, variations }]
        : []
    })
    .sort((a, b) => b.variations - a.variations)
}

export interface OwnMove {
  san: string
  games: number
  /** Points scored with a draw as half, over games with a result. Null without any. */
  score: number | null
}

/** What was played from a position in the user's own games, and how those games ended for them. */
export function ownMoves(
  fen: string,
  games: { fens: string[]; sans: string[]; color: 'w' | 'b'; result: string }[],
): OwnMove[] {
  const key = positionKey(fen)
  const found = new Map<string, { games: number; scores: number[] }>()
  for (const { fens, sans, color, result } of games) {
    const san = sans[fens.findIndex((candidate) => positionKey(candidate) === key)]
    if (!san) continue
    const entry = found.get(san) ?? { games: 0, scores: [] }
    entry.games += 1
    const score = scoreOf(result, color)
    if (score !== null) entry.scores.push(score)
    found.set(san, entry)
  }
  return [...found]
    .map(([san, { games: count, scores }]) => ({
      san,
      games: count,
      score: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null,
    }))
    .sort((a, b) => b.games - a.games)
}

/** 1, 0.5 or 0 for the given side, or null for an unfinished game. */
export function scoreOf(result: string, color: 'w' | 'b'): 0 | 0.5 | 1 | null {
  if (result === '1/2-1/2') return 0.5
  if (result !== '1-0' && result !== '0-1') return null
  return (result === '1-0') === (color === 'w') ? 1 : 0
}

export interface Departure {
  /** Index of the move that left the repertoire. */
  index: number
  played: string
  /** What the lines play there. */
  expected: string[]
  /** The openings those lines belong to. */
  openings: string[]
}

/**
 * The first move with which the user left the lines they chose to study. Null if they never did,
 * or if the opponent left first. Lines are compared by position, so move order doesn't matter.
 */
export function leftRepertoire(
  startFen: string,
  moves: Pick<GameMove, 'san' | 'fen' | 'color'>[],
  color: 'w' | 'b',
  chosen: Repertoire[],
): Departure | null {
  const book = new Map<string, { sans: Set<string>; openings: Set<string> }>()
  for (const opening of chosen.filter(({ side }) => side === color)) {
    for (const line of opening.lines) {
      const chess = new Chess()
      for (const san of line.moves.split(' ')) {
        const key = positionKey(chess.fen())
        const entry = book.get(key) ?? { sans: new Set(), openings: new Set() }
        entry.sans.add(san)
        entry.openings.add(opening.title)
        book.set(key, entry)
        chess.move(san)
      }
    }
  }
  let before = startFen
  for (const [index, move] of moves.entries()) {
    const entry = book.get(positionKey(before))
    before = move.fen
    if (move.color !== color) continue
    if (!entry) return null
    if (!entry.sans.has(move.san)) {
      return {
        index,
        played: move.san,
        expected: [...entry.sans],
        openings: [...entry.openings],
      }
    }
  }
  return null
}
