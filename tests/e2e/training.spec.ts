import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const square = (page: Page, name: string) => page.locator(`[data-square="${name}"]`)
const pieceOn = (page: Page, name: string) => square(page, name).locator('[data-piece]')
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function typeMove(page: Page, san: string) {
  await page.getByLabel('Type a move').fill(san)
  await page.keyboard.press('Enter')
}

const accessible = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map(({ id, nodes }) => [id, nodes[0]?.html])).toEqual([])
}

/** Imports a game the user lost as Black, and reviews it. */
async function reviewGame(page: Page, pgn: string, side: string) {
  await page.goto('/#/games')
  await button(page, 'Import a PGN').click()
  await page.getByLabel('Or paste a PGN').fill(pgn)
  await button(page, 'Read PGN').click()
  await page.getByLabel('Which player are you?').selectOption(side)
  await button(page, 'Import game').click()
  await page.locator('label').filter({ hasText: 'Quick' }).click()
  await button(page, 'Start review').click()
  await expect(page.getByTestId('eval-graph')).toBeVisible()
}

const scholarsMate = `[White "Ada"]
[Black "Ben"]
[Result "1-0"]

1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0`

let errors: string[]
test.beforeEach(({ page }) => {
  errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
})
test.afterEach(() => {
  expect(errors).toEqual([])
})

test('a mistake becomes an explanation, a puzzle, a plan and progress', async ({ page }) => {
  await reviewGame(page, scholarsMate, 'Ben')

  // The same mistake, explained at each level.
  await button(page, 'Go to your next mistake').click()
  const coach = page.getByRole('region', { name: 'Coach' })
  await expect(coach).toContainText('This allows Qxf7#, which is checkmate.')
  await expect(coach).toContainText('Shown by the engine’s line.')
  await expect(coach).toContainText(/Black’s winning chances went from about \d+% to 0%\./)
  await coach.getByText('What to look at before this move').click()
  await expect(coach).toContainText('Black’s pieces under threat')
  await coach.getByText('Change how the coach explains').click()
  await coach.getByText('Beginner', { exact: true }).click()
  await expect(coach).toContainText('This allows Qxf7# (queen takes pawn on f7)')
  await accessible(page)

  const found = page.getByRole('region', { name: 'Puzzles from this game' })
  await expect(found).toContainText('One position from this game')
  await found.getByRole('link', { name: 'Practice it' }).click()
  const puzzle = page.getByRole('region', { name: 'Puzzle', exact: true })
  await expect(puzzle).toContainText('Find the best move for White.')
  await expect(puzzle).toContainText('From your game against Ada. You’re on the other side now')

  // Hints come one at a time.
  await button(page, 'Hint').click()
  await expect(puzzle).toContainText('Look for: checkmates.')
  await button(page, 'Another hint').click()
  await expect(puzzle).toContainText('Move your queen on h5.')
  await accessible(page)

  await square(page, 'h5').click()
  await square(page, 'h3').click()
  await expect(puzzle).toContainText('Qh3 isn’t it. Try again.')
  await expect(pieceOn(page, 'h5')).toHaveAttribute('data-piece', 'wQ')
  await square(page, 'h5').click()
  await square(page, 'f7').click()
  await expect(puzzle).toContainText('Solved, with some help.')
  await expect(pieceOn(page, 'f7')).toHaveAttribute('data-piece', 'wQ')
  await accessible(page)
  await puzzle.getByRole('link', { name: 'See it in the game' }).click()
  await expect(page).toHaveURL(/ply=7$/)

  // Numbers come from that one game and that one puzzle.
  await page.goto('/#/progress')
  const plan = page.getByRole('region', { name: 'This week’s plan' })
  await expect(plan).toContainText('Based on your reviewed games.')
  await expect(plan.getByRole('listitem').filter({ hasText: 'Play and review' })).toContainText(
    '1 of 2',
  )
  await expect(plan.getByRole('listitem').filter({ hasText: 'Puzzles: checkmates' })).toContainText(
    'once in one game',
  )
  // Solved in the end, so it is practice done, though not a clean solve.
  await expect(plan.getByRole('listitem').filter({ hasText: 'Puzzles: checkmates' })).toContainText(
    '1 of 10',
  )
  await expect(page.getByRole('region', { name: 'Tactics', exact: true })).toContainText(
    /Checkmates010 of 1/,
  )
  await expect(page.getByRole('region', { name: 'Openings', exact: true })).toContainText(
    /as Black10%/,
  )
  await expect(page.getByRole('region', { name: 'Rating estimates' })).toContainText(
    'Not enough to go on: 0 of 10 rated puzzles.',
  )
  await expect(page.getByRole('region', { name: 'Recent activity' })).toContainText(
    '1 game saved, 1 review, 1 puzzle',
  )
  await plan.getByText('Change how much to practice').click()
  await plan.getByText('Light', { exact: true }).click()
  await expect(plan.getByRole('listitem').filter({ hasText: 'Puzzles: checkmates' })).toContainText(
    '1 of 5',
  )
  await page.getByText('Show the numbers').first().click()
  await expect(page.getByRole('table', { name: /reviewed games/ })).toContainText('Ada')
  await accessible(page)
})

test('library puzzles change the rating, and the solution can be replayed', async ({ page }) => {
  await page.goto('/#/training/tactics?theme=fork')
  const puzzle = page.getByRole('region', { name: 'Puzzle', exact: true })
  await expect(puzzle).toContainText('From the puzzle library.')
  await button(page, 'Show the solution').click()
  await expect(puzzle).toContainText('Here is the solution.')
  await expect(puzzle).toContainText('Forks: one piece attacking two targets at once')
  await expect(puzzle).toContainText(/Your tactics rating is now 9\d\d\./)
  await button(page, 'Next move').click()
  await button(page, 'Last move').click()
  await expect(button(page, 'Next move')).toBeDisabled()
  await accessible(page)

  const first = await puzzle.textContent()
  await button(page, 'Next puzzle').click()
  await expect(puzzle).toContainText('Find the best move')
  await button(page, 'Show the solution').click()
  expect(await puzzle.textContent()).not.toBe(first)

  await page.getByLabel('Kind').selectOption({ label: 'Due for another try' })
  await expect(page.getByText('Nothing is due.')).toBeVisible()
  await page.getByRole('link', { name: 'Recommended puzzles' }).click()
  await puzzle.getByRole('button', { name: 'Hint' }).waitFor()
  await page.locator('label').filter({ hasText: 'Harder' }).click()
  await expect(puzzle).toContainText('Find the best move')
})

test('an opening line is learned, practiced and remembered', async ({ page }) => {
  await page.goto('/#/training/openings')
  await page.getByRole('link', { name: /Italian Game/ }).click()
  const practice = page.getByRole('region', { name: 'Practice' })
  await expect(practice).toContainText('Play the move shown by the arrow.')
  const white = ['e4', 'Nf3', 'Bc4', 'd3']
  for (const [index, san] of white.entries()) {
    await expect(page.getByLabel('Type a move')).toBeVisible()
    await typeMove(page, san)
    if (index < 3) await expect(page.getByLabel('Type a move')).toHaveValue('')
  }
  await expect(practice).toContainText('That’s the whole line.')

  await button(page, 'Try it from memory').click()
  await expect(practice).toContainText('What do you play here?')
  await accessible(page)
  await typeMove(page, 'd4')
  await expect(practice).toContainText('d4 isn’t the move in this line.')
  await expect(pieceOn(page, 'd2')).toBeVisible()
  await button(page, 'Hint').click()
  await expect(practice).toContainText('Move your pawn on e2.')
  await button(page, 'Show the move').click()
  await expect(practice).toContainText('1. e4')
  for (const san of white) await typeMove(page, san)
  await expect(practice).toContainText('You reached the end, with some help.')
  const lines = page.getByRole('region', { name: 'Lines' }).getByRole('listitem')
  await expect(lines.first()).toContainText('Tried, not yet known')

  await button(page, 'Again').click()
  for (const san of white) await typeMove(page, san)
  await expect(practice).toContainText('The whole line from memory.')
  await expect(lines.first()).toContainText('Known')
  await page.reload()
  await expect(lines.first()).toContainText('Known')
  await page.goto('/#/training/openings')
  await expect(page.getByRole('link', { name: /Italian Game/ })).toContainText('1 of')
})

test('endgames are played against Stockfish and judged by their goal', async ({ page }) => {
  await page.goto('/#/training/endgames')
  await page.getByRole('link', { name: /King and queen/ }).click()
  const exercise = page.getByRole('region', { name: 'Exercise' })
  await expect(exercise).toContainText('Play White and win.')
  await button(page, 'Tip').click()
  await expect(exercise).toContainText('Keep the queen a knight’s move from the king.')
  await typeMove(page, 'Qd3')
  const moves = page.getByRole('list', { name: 'Moves', exact: true }).getByRole('button')
  await expect(moves).toHaveCount(2)
  await expect(button(page, 'Show a move')).toBeEnabled()
  await button(page, 'Show a move').click()
  await expect(page.locator('svg marker').first()).toBeAttached()
  await accessible(page)

  await button(page, 'Start over').click()
  await expect(page.getByText('No moves yet.')).toBeVisible()
  await typeMove(page, 'Qd5')
  await expect(exercise).toContainText('The win got away.')
  await expect(exercise).toContainText('Neither side has enough pieces left')
  await page.goto('/#/training/endgames')
  await expect(page.getByRole('link', { name: /King and queen/ })).toContainText('Tried')

  await page.goto('/#/progress')
  await expect(page.getByRole('region', { name: 'Training history' })).toContainText('Endgames')
})

test('the analysis board explains its recommendation', async ({ page }) => {
  await page.goto('/#/analysis')
  await button(page, 'I understand, turn it on').click()
  await button(page, 'Load FEN or PGN').click()
  await page.getByLabel(/Paste a FEN or a PGN/).fill('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1')
  await button(page, 'Load').click()
  await expect(page.getByTestId('recommendation')).toHaveText(
    'Ra8# is checkmate. The pattern is a back-rank mate.',
  )
  await expect(page.getByLabel('FEN of this position')).toHaveValue(
    '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',
  )
  await expect(page.getByRole('region', { name: 'What to look at' })).toContainText(
    'Checks for WhiteRa8#',
  )

  // A wasted move, then the same position again from a restarted engine.
  await expect(page.getByTestId('engine-status')).toContainText('done')
  await typeMove(page, 'Kh1')
  await expect(page.getByTestId('evaluation-change')).toContainText('The last move')
  await button(page, 'Restart engine').click()
  await expect(page.getByTestId('evaluation-change')).toContainText('The last move')
  await accessible(page)
})

test('unknown exercises lead back to the list', async ({ page }) => {
  await page.goto('/#/training/endgames/nothing')
  await page.getByRole('link', { name: 'See all endgames' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Endgames')
  await page.goto('/#/training/openings/nothing')
  await expect(page.getByRole('link', { name: 'See all openings' })).toBeVisible()
})

test('the opening explorer names moves and shows the user’s own results', async ({ page }) => {
  await page.goto('/#/games')
  await button(page, 'Import a PGN').click()
  await page.getByLabel('Or paste a PGN').fill(scholarsMate)
  await button(page, 'Read PGN').click()
  await page.getByLabel('Which player are you?').selectOption('Ada')
  await button(page, 'Import game').click()
  await expect(page).toHaveURL(/games\//)

  await page.goto('/#/training/openings')
  await page.getByRole('link', { name: 'Open the explorer' }).click()
  const named = page.getByRole('region', { name: 'Named moves' })
  await named.getByRole('button', { name: '1. e4' }).click()
  await expect(named).toContainText("King's Pawn Game")
  await named.getByRole('button', { name: '1… e5' }).click()
  const own = page.getByRole('region', { name: 'In your games' })
  await expect(own.getByRole('row', { name: '2. Bc4 1 100%' })).toBeVisible()
  await typeMove(page, 'Bc4')
  await expect(named).toContainText("Bishop's Opening")
  await accessible(page)
  await own.locator('label').filter({ hasText: 'Black' }).click()
  await expect(own).toContainText('None of your saved games as Black reached this position.')
  await button(page, 'Open in analysis').click()
  await expect(pieceOn(page, 'c4')).toHaveAttribute('data-piece', 'wB')
})

test('a repertoire is checked against the user’s games', async ({ page }) => {
  await reviewGame(page, scholarsMate, 'Ada')
  await page.goto('/#/training/openings/italian')
  await button(page, 'Add to my repertoire').click()
  await expect(button(page, 'In my repertoire')).toHaveAttribute('aria-pressed', 'true')
  await page.goto('/#/training/openings')
  const mine = page.getByRole('region', { name: 'My repertoire' })
  await expect(mine).toContainText('You left your lines first in 1 of your last game')
  await expect(mine).toContainText('you played 2. Bc4. The Italian Game lines play Nf3.')
  await accessible(page)
  await mine.getByRole('link', { name: 'Against Ben' }).click()
  await expect(page).toHaveURL(/ply=3$/)
  await expect(page.getByText(/Opening: Bishop's Opening/)).toBeVisible()
})

test('a typical opening mistake is punished from the right side', async ({ page }) => {
  await page.goto('/#/training/openings/italian')
  const mistakes = page.getByRole('region', { name: 'Typical mistakes' })
  await mistakes.getByRole('button', { name: /Punish 4. Nxe5/ }).click()
  const practice = page.getByRole('region', { name: 'Practice' })
  await expect(practice).toContainText('Nxe5 is a mistake. What is the answer?')
  await expect(practice).toContainText('After 1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5.')
  await typeMove(page, 'a6')
  await expect(practice).toContainText('a6 isn’t the answer.')
  await typeMove(page, 'Qg5')
  await expect(practice).toContainText('That’s the answer, with some help.')
  await expect(practice).toContainText('the queen attacks the knight on e5')
  await expect(mistakes.getByRole('listitem').first()).toContainText('Tried, not yet known')
  await accessible(page)
})

test('data can be backed up and restored in another browser', async ({ page, browser }) => {
  await reviewGame(page, scholarsMate, 'Ben')
  await page.goto('/#/settings')
  const download = page.waitForEvent('download')
  await button(page, 'Download a backup').click()
  const file = await (await download).path()

  const other = await (await browser.newContext()).newPage()
  await other.goto(`${new URL(page.url()).origin}/#/settings`)
  await other.getByLabel(/Restore a backup/).setInputFiles(file)
  await expect(other.getByRole('status')).toHaveText(
    'Added 1 game, 1 review and 0 training results.',
  )
  await other.getByLabel(/Restore a backup/).setInputFiles(file)
  await expect(other.getByRole('status')).toHaveText('There was nothing new to add.')
  // A file that failed can be chosen again, so the field is cleared every time.
  await other.getByLabel(/Restore a backup/).setInputFiles({
    name: 'wrong.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{}'),
  })
  await expect(other.getByRole('alert')).toHaveText('This isn’t a ChessAI Coach backup.')
  await expect(other.getByLabel(/Restore a backup/)).toHaveValue('')
  await accessible(other)
  await other.goto(`${new URL(page.url()).origin}/#/progress`)
  await expect(other.getByRole('region', { name: 'Results' })).toContainText(/Played1.*Lost1/)
  await other.context().close()
})
