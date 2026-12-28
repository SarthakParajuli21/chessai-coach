# ChessAI Coach

A free chess coach that runs entirely in your browser. Play Stockfish or bring your own games, find
out where they turned and why, and practice exactly what you got wrong. There is no account, no
server and no paid API.

![A reviewed game with an explanation of a blunder](docs/screenshots/review.png)

- [Features](#features)
- [Screenshots](#screenshots)
- [Getting started](#getting-started)
- [Using the app](#using-the-app)
- [How the coaching works](#how-the-coaching-works)
- [Your data](#your-data)
- [For developers](#for-developers)
- [Known limitations](#known-limitations)
- [Troubleshooting](#troubleshooting)
- [Fair play](#fair-play)
- [License and credits](#license-and-credits)

## Features

**Play.** Practice against Stockfish at six strengths, or play a friend on one board. Drag, click,
use the arrow keys or type moves. Undo, redo, resign and ask for hints. Games with hints are marked
as assisted.

**Analyze.** Explore any position with an evaluation bar and up to five candidate lines, at a depth
of 8 to 24. See what the last move did to the evaluation, and which checks, captures and threats
there are. Load and copy FEN and PGN.

**Review.** Check a whole game for inaccuracies, mistakes, blunders and missed wins, with a graph
of winning chances. Each move gets an explanation for beginners, intermediate or advanced players,
and the coach says whether the engine's line shows the reason or it is general advice.

**Train.**

- Puzzles made from tactics you missed or allowed in your own games
- A library of 868 rated puzzles: forks, pins, skewers, discovered attacks, double checks, defense
  and checkmates
- 11 openings to learn and play from memory, with 18 typical mistakes to punish
- An explorer for over 3,800 named openings, next to your own results
- 19 key endgames played out against Stockfish
- What you miss comes back after 1, 3, 7 and 21 days

**Track progress.** Follow accuracy, results, mistakes and training over time, see which openings,
tactics and endgames cost you most, and get a weekly plan that gives the reason for each item.

**Works offline.** The built app can be installed and runs without a connection, engine included.

## Screenshots

Taken with sample games.

| Dashboard                                         | Analysis, dark theme                                      |
| ------------------------------------------------- | --------------------------------------------------------- |
| ![Dashboard](docs/screenshots/dashboard.png)      | ![Analysis in dark theme](docs/screenshots/analysis.png)  |
| **Tactics**                                       | **Progress**                                              |
| ![A tactics puzzle](docs/screenshots/tactics.png) | ![Weekly plan and ratings](docs/screenshots/progress.png) |

## Getting started

### Requirements

- [Node.js](https://nodejs.org/) 22.22 or later, which includes npm
- A current browser. The automated tests run in Chromium.
- About 600 MB of disk space

### Install on Ubuntu or another Linux

Ubuntu's own Node.js package is often too old, so check it first:

```bash
node --version
```

If it is missing or older than 22.22, install a current version from the
[Node.js download page](https://nodejs.org/en/download). Then, with this repository's address in
place of `<repository-url>`:

```bash
git clone <repository-url> chessai-coach
cd chessai-coach
npm install
npm run dev
```

Open the address shown in the terminal, usually <http://localhost:5173>. Press `Ctrl+C` to stop.

The same commands should work on macOS and Windows, but have only been tested on Linux.

`npm install` downloads about 200 MB for Stockfish, because its package holds several engine
builds. The app uses only the smallest one, at about 2 MB.

### Run the built app

This is the version that can be installed and used offline:

```bash
npm run build
npm run preview
```

Open the address shown, usually <http://localhost:4173>. `dist/` can also be uploaded to any static
web host. Opening `dist/index.html` as a file doesn't work, because browsers block modules and
workers there. Installing and offline use need HTTPS or `localhost`.

## Using the app

1. **Get a game in.** Play one under **Play**, or import a PGN under **Games**. When importing, say
   which player you are, so that your mistakes can be told from your opponent's.
2. **Review it.** Open the game and choose **Start review**. Step through with the arrow keys, or
   use **Go to your next mistake**.
3. **Practice.** **Training** has puzzles from your games, openings, endgames and a weekly plan.
4. **Check your progress** after a few games. Trends need ten reviewed games, and rating estimates
   need 10 rated puzzles or 5 full games against a rated level.

On the board, use the arrow keys to move the cursor and `Enter` to pick up or place a piece.
Elsewhere, the left and right arrow keys step through the moves.

## How the coaching works

There is no language model. Stockfish scores the position before and after each move, and the coach
compares the winning chances, using the curve and thresholds Lichess publishes:

| Winning chance lost | Verdict    |
| ------------------- | ---------- |
| 5 points or more    | Inaccuracy |
| 10 points or more   | Mistake    |
| 15 points or more   | Blunder    |

It then looks for a cause it can check on the board or in the engine's line: checkmate, a piece left
to be taken, a fork, pin, skewer or discovered attack, lost or missed material, king safety, or
opening play. A tactic is named only if the engine's line really wins something with it. If nothing
fits, the coach says so and shows the better line.

- **Puzzles from your games** are made only where one move is clearly best and wins material or
  mates.
- **The tactics rating** is an Elo rating against the puzzles' Lichess ratings.
- **The playing estimate** uses only full games against Stockfish's rated levels, without hints or
  take-backs. It is on Stockfish's scale, not that of a club or website.
- **Accuracy** is the plain average of Lichess's per-move accuracy, so it can differ from the figure
  a chess site gives for the same game.
- **The opening explorer** shows how many named variations a move leads to, not how popular it is.

### The engine

The app uses Stockfish 19 Lite, the single-threaded WebAssembly build from
[Stockfish.js](https://github.com/nmrugg/stockfish.js), unmodified. It runs in a Web Worker on your
device, so analysis doesn't freeze the page. It is weaker than full Stockfish on a desktop, but far
stronger than any human.

## Your data

**Where it is kept.** Games, reviews and training are in your browser's IndexedDB. Settings and the
game in progress are in its local storage. Data belongs to one browser and one address, so the
development server and the built app don't share it.

**Backup.** Go to **Settings → Your data → Download a backup** for a JSON file of your games,
reviews, puzzles, training and repertoire. **Restore a backup** adds what is in a file to what is
already there. It never deletes or replaces anything, and leaves out damaged entries. The theme,
coach level, weekly plan and the game in progress are not in the file.

**Privacy.** The app has no analytics and sends nothing anywhere. It makes no requests except for
its own files. Clearing your browser data also deletes your games, so keep a backup.

## For developers

### Commands

| Command              | What it does                                         |
| -------------------- | ---------------------------------------------------- |
| `npm run dev`        | Start the development server                         |
| `npm run build`      | Check types and build to `dist/`                     |
| `npm run preview`    | Serve the build                                      |
| `npm run typecheck`  | Check types                                          |
| `npm run lint`       | Run ESLint                                           |
| `npm run format`     | Format the code with Prettier                        |
| `npm test`           | Run unit, component and integration tests            |
| `npm run test:watch` | Rerun tests as files change                          |
| `npm run test:e2e`   | Test the build in a browser, including accessibility |
| `npm run check`      | Formatting, lint, tests and build in one go          |

The browser tests need a build and Chromium:

```bash
npx playwright install chromium
npm run build
npm run test:e2e
```

To use a Chromium you already have, set `PLAYWRIGHT_CHROMIUM_PATH` to its location instead of
running the first command.

### Technology

| Part      | Built with                                                  |
| --------- | ----------------------------------------------------------- |
| Interface | React, TypeScript, Tailwind CSS, React Router, Recharts     |
| Chess     | chess.js, react-chessboard, Stockfish.js (WebAssembly)      |
| Data      | Dexie for IndexedDB, Zustand for settings, Zod for checking |
| Build     | Vite                                                        |
| Tests     | Vitest, Testing Library, Playwright, axe                    |

### Project structure

```text
src/
  app/        Routes and the application shell
  features/   One folder per area: play, analysis, games, review, training, progress…
  domain/     Chess rules, PGN, move verdicts, coaching and statistics, with no browser code
  engine/     Stockfish worker, its message parser and search queue
  data/       Saved games, backup, sessions and preferences
  ui/         Design system and boards
  content/    Puzzles, opening lines and names, endgames
scripts/      Build the content from its sources, check it, and make the build work offline
tests/
  integration/  Checks reviews, openings and endgames with the real engine
  e2e/          Browser tests of the build
docs/         Screenshots
```

### Architecture

- `domain/` holds plain functions, so the chess logic can be tested without a browser.
- `engine/engineClient.ts` runs one search at a time. A cancelled search is stopped and its output
  thrown away before the next begins, so a result always belongs to the position it was asked for.
- Reviews store the engine's evaluations. Explanations are worked out from them, so improving the
  coach also improves old reviews.
- `scripts/offline.ts` writes a service worker that stores each build as a whole. A new version
  takes over once every tab with the old one is closed.

See [CONTRIBUTING.md](CONTRIBUTING.md) to get involved and [CHANGELOG.md](CHANGELOG.md) for changes.

## Known limitations

- Only Chromium is tested. Firefox and Safari should work, but nobody has checked.
- There is no sync between devices. Moving data takes a backup file.
- Only standard chess is supported, not Chess960 or other variants.
- PGN variations and comments are not kept when a game is imported.
- Advice on quiet positions is general. The coach can measure what a move cost, but often can't
  prove a single reason for it.
- The Beginner and Casual levels have no rating, because the engine doesn't define one for them.
- Deep reviews of long games can take several minutes on slower devices.

## Troubleshooting

**“Found another Vite dev process for this project.”** The server is already running. Open the
address in the message, or stop the other one with `Ctrl+C` in its terminal.

**My games are gone.** You are probably at a different address, such as port 4173 instead of 5173,
or in another browser or a private window. Open the first address again and download a backup there.

**“Your browser may be blocking storage.”** Allow site data for the address, or leave private
browsing.

**The engine stopped.** Choose **Restart engine** under Analysis, or reload the page. It needs
WebAssembly, which some hardened browser settings turn off.

**An old version keeps appearing.** Close every tab of the app, then open it again.

**The browser tests can't find a browser.** Run `npx playwright install chromium`, or set
`PLAYWRIGHT_CHROMIUM_PATH`.

**Browser tests that download files fail with `ENOENT`.** The Chromium that Ubuntu installs as a snap
can't share files through `/tmp` or hidden folders. Keep the project elsewhere in your home folder,
or use the Chromium that Playwright installs.

## Fair play

ChessAI Coach is for private practice, study and finished games. It has no browser extension or
overlay and doesn't connect to live games. The engine stays off in analysis until you confirm this,
and two-player games have no hints. Don't use it, or any engine, during a rated or live game against
another person.

## License and credits

ChessAI Coach is free software under the [GNU General Public License, version 3 or later](LICENSE).

- [Stockfish.js](https://github.com/nmrugg/stockfish.js) by Nathan Rugg, based on
  [Stockfish](https://stockfishchess.org/), under GPL-3.0
- Puzzles from the [Lichess puzzle database](https://database.lichess.org/#puzzles) and opening
  names from [chess-openings](https://github.com/lichess-org/chess-openings), both CC0

The other libraries are under the MIT, ISC, BSD and Apache 2.0 licenses. Every build includes their
full notices as `licenses.md`, linked under **Settings → About**. If you host the app, keep that file
and offer the source code, as the GPL requires.
