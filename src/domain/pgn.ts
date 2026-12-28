import { Chess } from 'chess.js'
import { gameFromSans, statusOf, type Game } from './game'
import { parseFen, START_FEN } from './position'

export type Result = '1-0' | '0-1' | '1/2-1/2' | '*'

export interface GameDetails {
  white: string
  black: string
  result: Result
  /** PGN date, YYYY.MM.DD, with ?? for unknown parts. */
  date: string
  event: string
}

export interface ParsedGame {
  game: Game
  details: GameDetails
}

export interface PgnImport {
  games: ParsedGame[]
  errors: { index: number; message: string }[]
}

/**
 * Splits a file into games and rewrites `;` comments as `{}` ones, which chess.js can read.
 * Works through characters so that brackets and semicolons inside comments are left alone.
 */
export function splitPgn(text: string): string[] {
  const games: string[] = []
  let current = ''
  let sawMoves = false
  let inComment = false

  for (const line of text.replace(/^\uFEFF/, '').split(/\r\n?|\n/)) {
    if (!inComment && /^\s*\[[A-Za-z0-9_]+\s+"/.test(line)) {
      if (sawMoves) {
        games.push(current)
        current = ''
        sawMoves = false
      }
      current += `${line.trim()}\n`
      continue
    }
    if (!inComment && line.startsWith('%')) continue

    let output = ''
    for (let i = 0; i < line.length; i++) {
      const char = line.charAt(i)
      if (!inComment && char === ';') {
        output += `{${line.slice(i + 1).replace(/[{}]/g, '')}}`
        break
      }
      if (char === '{') inComment = true
      if (char === '}') inComment = false
      output += char
    }
    if (output.trim() && !sawMoves) {
      sawMoves = true
      // chess.js needs a blank line between the tags and the moves.
      current += '\n'
    }
    current += `${output}\n`
  }
  if (current.trim()) games.push(current)
  return games
}

function parseGame(pgn: string): ParsedGame {
  const chess = new Chess()
  chess.loadPgn(pgn)
  const headers = chess.getHeaders()

  const variant = headers.Variant
  if (variant && !/^(standard|from position)$/i.test(variant)) {
    throw new Error(`${variant} games aren’t supported.`)
  }

  let startFen = START_FEN
  if (headers.FEN) {
    const parsed = parseFen(headers.FEN)
    if (!parsed.ok) throw new Error(parsed.error)
    startFen = parsed.fen
  }

  const sans = chess.history()
  if (sans.length === 0) throw new Error('It has no moves.')
  const game = gameFromSans(startFen, sans)
  const text = (key: string, fallback: string) => {
    const value = headers[key]?.trim()
    return value && value !== '?' ? value : fallback
  }
  return {
    game,
    details: {
      white: text('White', 'White'),
      black: text('Black', 'Black'),
      date: text('Date', '????.??.??'),
      event: text('Event', ''),
      result: resultOf(game, headers.Result),
    },
  }
}

/** Uses the board when it settles the game, otherwise what the file or the players say. */
export function resultOf(game: Game, stated?: string): Result {
  const status = statusOf({ ...game, ply: game.moves.length })
  if (status.over && status.reason === 'checkmate') return status.winner === 'w' ? '1-0' : '0-1'
  if (stated === '1-0' || stated === '0-1' || stated === '1/2-1/2') return stated
  return status.over ? '1/2-1/2' : '*'
}

export function parsePgn(text: string): PgnImport {
  const result: PgnImport = { games: [], errors: [] }
  splitPgn(text).forEach((pgn, index) => {
    try {
      result.games.push(parseGame(pgn))
    } catch (error) {
      result.errors.push({ index, message: describe(error) })
    }
  })
  return result
}

function describe(error: unknown) {
  const message = error instanceof Error ? error.message : ''
  const illegal = /^Invalid move in PGN: (.+)$/.exec(message)
  if (illegal?.[1]) return `“${illegal[1]}” isn’t a legal move at that point.`
  if (message.startsWith('Expected')) return 'The notation couldn’t be read.'
  return message || 'The notation couldn’t be read.'
}

// chess.js writes tag values as they are, so quotes would break the file.
const tagValue = (value: string) => value.replace(/["\\]/g, "'").replace(/\s+/g, ' ').trim()

export function toPgn(game: Game, details: GameDetails): string {
  const chess = new Chess(game.startFen)
  chess.setHeader('Event', tagValue(details.event) || '?')
  chess.setHeader('Date', tagValue(details.date) || '????.??.??')
  chess.setHeader('White', tagValue(details.white) || '?')
  chess.setHeader('Black', tagValue(details.black) || '?')
  chess.setHeader('Result', details.result)
  for (const { san } of game.moves) chess.move(san)
  return `${chess.pgn({ maxWidth: 80 })}\n`
}

export function todayPgn(now = new Date()) {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${String(now.getFullYear())}.${pad(now.getMonth() + 1)}.${pad(now.getDate())}`
}

/** The day a PGN date stands for. Null when part of it is unknown, or there is no such day. */
export function parseDate(date: string): Date | null {
  const match = /^(\d{4})\.(\d\d?)\.(\d\d?)$/.exec(date)
  if (!match) return null
  const [year = 0, month = 0, day = 0] = match.slice(1).map(Number)
  const parsed = new Date(year, month - 1, day)
  const exists = parsed.getFullYear() === year && parsed.getMonth() === month - 1
  return exists ? parsed : null
}
