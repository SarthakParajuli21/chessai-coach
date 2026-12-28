import type { SearchRequest } from './engineClient'

export interface Level {
  id: string
  name: string
  description: string
  /** Stockfish's own rating for this strength. Null for levels that have none. */
  rating: number | null
  /** Share of moves chosen at random, for levels below what the engine offers itself. */
  randomMoves: number
  search: Pick<SearchRequest, 'depth' | 'moveTime' | 'options'>
}

const rated = (elo: number): Level['search'] => ({
  depth: 14,
  moveTime: 500,
  options: { UCI_LimitStrength: true, UCI_Elo: elo },
})

export const levels: Level[] = [
  {
    id: 'beginner',
    name: 'Beginner',
    description: 'Often plays without a plan and leaves pieces to be taken.',
    rating: null,
    randomMoves: 0.35,
    search: { depth: 1, options: { 'Skill Level': 0 } },
  },
  {
    id: 'casual',
    name: 'Casual',
    description: 'Sees simple captures but makes regular mistakes.',
    rating: null,
    randomMoves: 0.12,
    search: { depth: 2, options: { 'Skill Level': 0 } },
  },
  {
    id: 'club',
    name: 'Club',
    description: 'Stockfish limited to a 1500 rating.',
    rating: 1500,
    randomMoves: 0,
    search: rated(1500),
  },
  {
    id: 'strong',
    name: 'Strong',
    description: 'Stockfish limited to a 2000 rating.',
    rating: 2000,
    randomMoves: 0,
    search: rated(2000),
  },
  {
    id: 'master',
    name: 'Master',
    description: 'Stockfish limited to a 2500 rating.',
    rating: 2500,
    randomMoves: 0,
    search: rated(2500),
  },
  {
    id: 'full',
    name: 'Full strength',
    description: 'No limits. Stronger than any human player.',
    rating: null,
    randomMoves: 0,
    search: { depth: 18, moveTime: 1500 },
  },
]

export const levelById = (id: string) => levels.find((level) => level.id === id) ?? levels[1]
