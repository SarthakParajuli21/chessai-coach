import type { Color } from 'chess.js'
import { z } from 'zod'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { gameFromSans, newGame, type Game } from '@/domain/game'

/** crypto.randomUUID needs a secure context, which a plain http address on a local network isn't. */
export const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')

const storedGame = z.object({ startFen: z.string(), sans: z.array(z.string()), ply: z.number() })

/** Only the moves are stored. Everything else is rebuilt, and checked, when it is loaded. */
const packGame = (game: Game) => ({
  startFen: game.startFen,
  sans: game.moves.map((move) => move.san),
  ply: game.ply,
})

function unpackGame(value: z.infer<typeof storedGame>): Game | null {
  try {
    return gameFromSans(value.startFen, value.sans, value.ply)
  } catch {
    return null
  }
}

export interface PlaySetup {
  opponent: 'engine' | 'human'
  levelId: string
  playerColor: Color
}

type Resignation = Color | null

interface PlayState {
  /** Null until the first game starts. */
  setup: PlaySetup | null
  game: Game
  /** The side that resigned. */
  resigned: Resignation
  assisted: boolean
  /** True once an earlier move has been replaced. */
  tookBack: boolean
  /** Library entry for this game. */
  gameId: string
  /** What was last saved to the library, so that looking back through the game doesn't save again. */
  savedAs: string | null
  start: (setup: PlaySetup, startFen?: string) => void
  setGame: (game: Game) => void
  resign: (color: Color) => void
  markAssisted: () => void
  markSaved: (savedAs: string) => void
}

const storedPlay = z.object({
  setup: z
    .object({
      opponent: z.enum(['engine', 'human']),
      levelId: z.string(),
      playerColor: z.enum(['w', 'b']),
    })
    .nullable(),
  game: storedGame,
  resigned: z.enum(['w', 'b']).nullable(),
  assisted: z.boolean(),
  // Games begun before this was recorded can't be vouched for.
  tookBack: z.boolean().catch(true),
  gameId: z.string(),
  savedAs: z.string().nullable().catch(null),
})

export const usePlaySession = create<PlayState>()(
  persist(
    (set) => ({
      setup: null,
      game: newGame(),
      resigned: null,
      assisted: false,
      tookBack: false,
      gameId: '',
      savedAs: null,
      start: (setup, startFen) => {
        set({
          setup,
          game: newGame(startFen),
          resigned: null,
          assisted: false,
          tookBack: false,
          gameId: newId(),
          savedAs: null,
        })
      },
      setGame: (game) => {
        set((state) => ({
          game,
          // Looking back keeps the same moves. Playing on from an earlier point replaces some.
          tookBack: state.tookBack || state.game.moves.some((move, i) => move !== game.moves[i]),
        }))
      },
      resign: (resigned) => {
        set({ resigned })
      },
      markAssisted: () => {
        set({ assisted: true })
      },
      markSaved: (savedAs) => {
        set({ savedAs })
      },
    }),
    {
      name: 'chessai-play',
      partialize: ({ setup, game, resigned, assisted, tookBack, gameId, savedAs }) => ({
        setup,
        game: packGame(game),
        resigned,
        assisted,
        tookBack,
        gameId,
        savedAs,
      }),
      merge: (stored, current) => {
        const parsed = storedPlay.safeParse(stored)
        const game = parsed.success ? unpackGame(parsed.data.game) : null
        return parsed.success && game ? { ...current, ...parsed.data, game } : current
      },
    },
  ),
)

interface AnalysisState {
  /** Changes whenever a different game is opened. */
  gameId: string
  game: Game
  depth: number
  lines: number
  /** Follows or changes the current game. */
  setGame: (game: Game) => void
  /** Replaces it with another. */
  openGame: (game: Game) => void
  setDepth: (depth: number) => void
  setLines: (lines: number) => void
}

export const depthRange = { min: 8, max: 24 }
export const lineRange = { min: 1, max: 5 }

const storedAnalysis = z.object({
  gameId: z.string().catch(() => newId()),
  game: storedGame,
  depth: z.number().int().min(depthRange.min).max(depthRange.max).catch(16),
  lines: z.number().int().min(lineRange.min).max(lineRange.max).catch(3),
})

export const useAnalysisSession = create<AnalysisState>()(
  persist(
    (set) => ({
      gameId: newId(),
      game: newGame(),
      depth: 16,
      lines: 3,
      setGame: (game) => {
        set({ game })
      },
      openGame: (game) => {
        set({ game, gameId: newId() })
      },
      setDepth: (depth) => {
        set({ depth })
      },
      setLines: (lines) => {
        set({ lines })
      },
    }),
    {
      name: 'chessai-analysis',
      partialize: ({ gameId, game, depth, lines }) => ({
        gameId,
        game: packGame(game),
        depth,
        lines,
      }),
      merge: (stored, current) => {
        const parsed = storedAnalysis.safeParse(stored)
        const game = parsed.success ? unpackGame(parsed.data.game) : null
        return parsed.success && game ? { ...current, ...parsed.data, game } : current
      },
    },
  ),
)
