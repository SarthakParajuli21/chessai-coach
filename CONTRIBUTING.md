# Contributing

Bug reports, ideas and pull requests are welcome.

## Reporting a bug

Open an issue with what you did, what you expected and what happened instead. Add your browser and,
for chess problems, the FEN or PGN. Please don't attach a backup file, since it holds all your games.
For security problems, see [SECURITY.md](SECURITY.md).

## Making a change

1. Follow [Getting started](README.md#getting-started) to run the app.
2. Create a branch from `main`.
3. Make the change, with a test that fails without it.
4. Run `npm run check` and `npm run test:e2e`. Both must pass.
5. Open a pull request that says what changed and why.

For anything large, open an issue first so we can agree on the approach.

## Principles

- **Local first.** No accounts, servers, paid APIs or tracking. The app makes no outside requests.
- **Honest coaching.** Say only what the engine or the board shows. Label estimates, and show an
  empty state rather than an invented number.
- **Fair play.** Nothing that helps during live games against other people.
- **Accessible.** Everything works with a keyboard, and color never carries meaning alone.
- **Few dependencies.** New ones need a good reason and a license compatible with the GPL.

## Code

- Chess logic belongs in `src/domain/` as plain functions without browser code.
- Changing the stored data needs a new version in `src/data/db.ts`, an upgrade that keeps existing
  data, and a test for it. Check whether `src/data/backup.ts` has to change too.
- Prettier and ESLint settle style. Comments explain why, not what.

## Content

The JSON files in `src/content/data/` are generated, so change the scripts rather than the files:

| Content  | How to rebuild or check it                                                             |
| -------- | -------------------------------------------------------------------------------------- |
| Puzzles  | `node scripts/build-puzzles.mjs <file>` with the decompressed Lichess puzzle CSV       |
| Openings | `node scripts/build-openings.mjs <folder>` with `a.tsv` to `e.tsv` from chess-openings |
| Endgames | Edit `src/content/endgames.ts`, then run `node scripts/verify-endgames.mjs` (online)   |
| Mistakes | Edit `src/content/openingMistakes.ts`; `npm test` checks them with Stockfish           |

Keep existing ids, because saved training refers to them. After rebuilding, run `npm run format`.

Contributions are accepted under the project's license, GPL-3.0-or-later.
