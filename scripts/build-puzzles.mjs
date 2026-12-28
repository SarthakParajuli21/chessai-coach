// Selects the built-in puzzles from the Lichess puzzle database (CC0).
// Usage: node scripts/build-puzzles.mjs <decompressed lichess_db_puzzle.csv>
// The file may be cut short: https://database.lichess.org/#puzzles
import { Chess } from 'chess.js'
import { createReadStream, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'

const themes = {
  fork: 'fork',
  pin: 'pin',
  skewer: 'skewer',
  discoveredAttack: 'discovered-attack',
  hangingPiece: 'hanging-piece',
  backRankMate: 'back-rank-mate',
  smotheredMate: 'smothered-mate',
  mateIn1: 'mate',
  mateIn2: 'mate',
  mateIn3: 'mate',
  doubleCheck: 'double-check',
  defensiveMove: 'defense',
}
// Added after the first selection, and chosen separately so that the first puzzles stay the same.
const later = new Set(['double-check', 'defense'])
const RATING_STEP = 300
const PER_BUCKET = 16
const quota = new Map()
const chosen = []

function valid(fen, moves, isMate) {
  const chess = new Chess(fen)
  try {
    for (const move of moves) chess.move(move)
  } catch {
    return false
  }
  return moves.length % 2 === 0 && (!isMate || chess.isCheckmate())
}

const input = createInterface({ input: createReadStream(process.argv[2]) })
for await (const line of input) {
  const [id, fen, moveText, rating, deviation, popularity, plays, themeText] = line.split(',')
  if (!themeText || !/^\w{5}$/.test(id)) continue
  const value = Number(rating)
  if (value < 600 || value >= 2400) continue
  if (Number(deviation) > 85 || Number(popularity) < 88 || Number(plays) < 300) continue
  const moves = moveText.split(' ')
  if (moves.length > 8) continue
  const names = themeText.split(' ')
  const found = [...new Set(names.flatMap((name) => themes[name] ?? []))]
  const bucket = Math.floor(value / RATING_STEP)
  const hasRoom = (theme) => (quota.get(`${theme}:${bucket}`) ?? 0) < PER_BUCKET
  const first = found.some((theme) => !later.has(theme) && hasRoom(theme))
  if (!first && !found.some((theme) => later.has(theme) && hasRoom(theme))) continue
  if (
    !valid(
      fen,
      moves,
      names.some((name) => name.startsWith('mate')),
    )
  )
    continue
  for (const theme of found) {
    if (!first && !later.has(theme)) continue
    const key = `${theme}:${bucket}`
    quota.set(key, (quota.get(key) ?? 0) + 1)
  }
  chosen.push([id, fen, moveText, value, found.join(' ')])
}

chosen.sort((a, b) => a[3] - b[3])
writeFileSync(
  new URL('../src/content/data/puzzles.json', import.meta.url),
  `[\n${chosen.map((puzzle) => JSON.stringify(puzzle)).join(',\n')}\n]\n`,
)
console.log(`${chosen.length} puzzles`)
for (const [key, count] of [...quota].sort()) console.log(key, count)
