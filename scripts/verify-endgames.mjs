// Checks every training endgame against the Lichess tablebase. Needs an internet connection.
// Usage: node scripts/verify-endgames.mjs
import { endgames } from '../src/content/endgames.ts'

let failed = false
for (const { id, fen, side, goal } of endgames) {
  const url = `https://tablebase.lichess.ovh/standard?fen=${fen.replaceAll(' ', '_')}`
  const { category, dtm } = await (await fetch(url)).json()
  const ok = category === goal && fen.split(' ')[1] === side
  failed ||= !ok
  console.log(
    ok ? 'ok  ' : 'FAIL',
    id,
    `goal ${goal}, tablebase ${category}, mate in ${dtm ?? '-'} plies`,
  )
}
process.exit(failed ? 1 : 0)
