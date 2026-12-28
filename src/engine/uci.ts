import type { Color } from 'chess.js'
import type { EngineLine } from '@/domain/evaluation'
import { opposite } from '@/domain/position'

export interface EngineInfo extends EngineLine {
  /** 1 for the best line, 2 for the next, and so on. */
  rank: number
  nodesPerSecond: number
}

/** Reads a search report. `turn` is the side to move, whose view the engine reports scores from. */
export function parseInfo(message: string, turn: Color): EngineInfo | null {
  if (!message.startsWith('info ') || /\b(lowerbound|upperbound)\b/.test(message)) return null
  const score = /\bscore (cp|mate) (-?\d+)/.exec(message)
  const depth = /\bdepth (\d+)/.exec(message)
  const pv = /\bpv (.+)$/.exec(message)
  if (!score || !depth || !pv?.[1]) return null

  const value = Number(score[2])
  const base = {
    depth: Number(depth[1]),
    rank: Number(/\bmultipv (\d+)/.exec(message)?.[1] ?? 1),
    nodesPerSecond: Number(/\bnps (\d+)/.exec(message)?.[1] ?? 0),
    pv: pv[1].trim().split(/\s+/),
  }
  if (score[1] === 'mate') {
    const winner = value > 0 ? turn : opposite(turn)
    return { ...base, score: { kind: 'mate', moves: Math.abs(value), winner } }
  }
  // `|| 0` turns -0 into 0.
  return { ...base, score: { kind: 'cp', cp: (turn === 'w' ? value : -value) || 0 } }
}

export function parseBestMove(message: string): string | null | undefined {
  const match = /^bestmove (\S+)/.exec(message)
  if (!match) return undefined
  return match[1] === '(none)' ? null : match[1]
}
