// Builds the opening names and practice lines from the Lichess openings list (CC0).
// Usage: node scripts/build-openings.mjs <folder with a.tsv to e.tsv>
// Source: https://github.com/lichess-org/chess-openings
import { Chess } from 'chess.js'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { repertoire } from './repertoire.mjs'

const keyOf = (fen) => fen.split(' ').slice(0, 4).join(' ')
const MAX_PLIES = 22
const rows = ['a', 'b', 'c', 'd', 'e'].flatMap((letter) =>
  readFileSync(join(process.argv[2], `${letter}.tsv`), 'utf8')
    .trim()
    .split('\n')
    .slice(1)
    .map((line) => {
      const [eco, name, pgn] = line.split('\t')
      const chess = new Chess()
      chess.loadPgn(pgn)
      const keys = chess.history({ verbose: true }).map(({ after }) => keyOf(after))
      return { eco, name, sans: chess.history(), keys, key: keyOf(chess.fen()) }
    }),
)
const write = (name, value) => {
  writeFileSync(new URL(`../src/content/data/${name}.json`, import.meta.url), value)
}

// Positions rather than moves, so that openings reached by another move order are recognized.
write(
  'openings',
  `{\n${rows.map(({ key, eco, name }) => `${JSON.stringify(key)}: ${JSON.stringify([eco, name])}`).join(',\n')}\n}\n`,
)

// For the explorer: every position on the way to a named one, with how many names lie beyond it.
const tree = new Map()
for (const { keys } of rows) for (const key of keys) tree.set(key, (tree.get(key) ?? 0) + 1)
write(
  'openingTree',
  `{\n${[...tree].map(([key, count]) => `${JSON.stringify(key)}: ${count}`).join(',\n')}\n}\n`,
)

const lines = repertoire.map(({ lines: names, ...opening }) => ({
  ...opening,
  lines: names.map((name) => {
    const best = rows
      .filter((row) => row.name === name && row.sans.length <= MAX_PLIES)
      .sort((a, b) => b.sans.length - a.sans.length)[0]
    if (!best) throw new Error(`No line called “${name}”`)
    return { name, moves: best.sans.join(' ') }
  }),
}))
write('repertoire', `${JSON.stringify(lines, null, 2)}\n`)
console.log(`${rows.length} openings, ${lines.length} to practice`)
