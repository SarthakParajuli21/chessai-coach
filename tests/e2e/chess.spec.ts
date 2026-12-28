import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const square = (page: Page, name: string) => page.locator(`[data-square="${name}"]`)
const pieceOn = (page: Page, name: string) => square(page, name).locator('[data-piece]')
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name })

async function clickMove(page: Page, from: string, to: string) {
  await square(page, from).click()
  await square(page, to).click()
}

/** Moves the mouse in steps, as a hand does. The board ignores a jump with nothing in between. */
async function dragMove(page: Page, from: string, to: string) {
  const [start, end] = await Promise.all([from, to].map((name) => square(page, name).boundingBox()))
  if (!start || !end) throw new Error('No such square')
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2)
  await page.mouse.down()
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 10 })
  await page.mouse.up()
}

async function startGame(
  page: Page,
  options: { opponent?: string; level?: RegExp; side?: string; fen?: string },
) {
  await page.goto('/#/play')
  const choose = (name: string | RegExp) => page.locator('label').filter({ hasText: name }).click()
  if (options.opponent) await choose(options.opponent)
  if (options.level) await choose(options.level)
  if (options.side) await choose(options.side)
  if (options.fen) await page.getByLabel('Starting position (optional)').fill(options.fen)
  await button(page, 'Start game').click()
  await expect(page.getByRole('application')).toBeVisible()
}

async function openAnalysis(page: Page, text?: string) {
  await page.goto('/#/analysis')
  await button(page, 'I understand, turn it on').click()
  if (text) {
    await button(page, 'Load FEN or PGN').click()
    await page.getByLabel(/Paste a FEN or a PGN/).fill(text)
    await page.getByRole('button', { name: 'Load', exact: true }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
}

const accessible = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map(({ id, nodes }) => [id, nodes[0]?.html])).toEqual([])
}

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

test.describe('playing', () => {
  test('click, drag, illegal moves, undo, redo, flip and reload', async ({ page, isMobile }) => {
    await startGame(page, { opponent: 'Two players' })
    await clickMove(page, 'e2', 'e4')
    await expect(pieceOn(page, 'e4')).toHaveAttribute('data-piece', 'wP')

    if (isMobile) await clickMove(page, 'e7', 'e5')
    else await dragMove(page, 'e7', 'e5')
    await expect(pieceOn(page, 'e5')).toHaveAttribute('data-piece', 'bP')

    await clickMove(page, 'g1', 'g3')
    await expect(pieceOn(page, 'g1')).toHaveAttribute('data-piece', 'wN')

    await button(page, 'Undo').click()
    await expect(pieceOn(page, 'e7')).toBeVisible()
    await button(page, 'Redo').click()
    await expect(pieceOn(page, 'e5')).toBeVisible()

    const top = async (name: string) => (await square(page, name).boundingBox())?.y ?? 0
    expect(await top('a8')).toBeLessThan(await top('a1'))
    await button(page, 'Flip board').click()
    await expect.poll(async () => (await top('a8')) > (await top('a1'))).toBe(true)

    await page.reload()
    await expect(pieceOn(page, 'e5')).toBeVisible()
    await expect(
      page.getByRole('list', { name: 'Moves', exact: true }).getByRole('button'),
    ).toHaveText(['e4', 'e5'])
  })

  test('checkmate ends the game, saves it, and leads to a review', async ({ page }) => {
    await startGame(page, { opponent: 'Two players' })
    for (const [from, to] of [
      ['f2', 'f3'],
      ['e7', 'e5'],
      ['g2', 'g4'],
      ['d8', 'h4'],
    ] as const) {
      await clickMove(page, from, to)
      await expect(pieceOn(page, to)).toBeVisible()
    }
    await expect(page.getByText('Checkmate. Black wins.')).toBeVisible()
    await page.getByRole('link', { name: 'Review this game' }).click()
    await button(page, 'Start review').click()
    await button(page, 'Go to the next mistake').click()
    await page.getByRole('button', { name: 'g4, Blunder' }).click()
    await expect(page.getByText('This allows Qh4#, which is checkmate.')).toBeVisible()
  })

  test('promotes to the chosen piece', async ({ page }) => {
    await startGame(page, { opponent: 'Two players', fen: '8/P3k3/8/8/8/8/8/4K3 w - - 0 1' })
    await clickMove(page, 'a7', 'a8')
    await accessible(page)
    await button(page, 'knight').click()
    await expect(pieceOn(page, 'a8')).toHaveAttribute('data-piece', 'wN')
  })

  test('can be played with the keyboard alone', async ({ page }) => {
    await startGame(page, { opponent: 'Two players' })
    await page.getByRole('application').focus()
    for (const key of ['ArrowUp', 'Enter', 'ArrowUp', 'ArrowUp', 'Enter'])
      await page.keyboard.press(key)
    await expect(pieceOn(page, 'e4')).toHaveAttribute('data-piece', 'wP')
    await page.getByLabel('Type a move').fill('Nc6')
    await page.keyboard.press('Enter')
    await expect(pieceOn(page, 'c6')).toHaveAttribute('data-piece', 'bN')
    await page.getByLabel('Type a move').fill('Ke5')
    await page.keyboard.press('Enter')
    await expect(page.getByText('That isn’t a legal move here.')).toBeVisible()
  })

  test('rejects an impossible starting position', async ({ page }) => {
    await page.goto('/#/play')
    await page.getByLabel('Starting position (optional)').fill('4k3/4R3/8/8/8/8/8/4K3 w - - 0 1')
    await button(page, 'Start game').click()
    await expect(page.getByText(/This position can’t happen/)).toBeVisible()
  })

  test('Stockfish answers, gives hints, and handles take-backs', async ({ page }) => {
    await startGame(page, { level: /^Club/ })
    await clickMove(page, 'd2', 'd4')
    const moves = page.getByRole('list', { name: 'Moves', exact: true }).getByRole('button')
    await expect(moves).toHaveCount(2)
    await button(page, 'Hint').click()
    await expect(page.getByText(/Marked as assisted/)).toBeVisible()
    await button(page, 'Undo').click()
    await expect(pieceOn(page, 'd2')).toBeVisible()
    await clickMove(page, 'e2', 'e4')
    await expect(moves).toHaveCount(2)
    await expect(moves.first()).toHaveText('e4')
    await accessible(page)
  })

  test('Stockfish opens when you play Black, and resigning saves the game', async ({ page }) => {
    await startGame(page, { side: 'Black' })
    const moves = page.getByRole('list', { name: 'Moves', exact: true }).getByRole('button')
    await expect(moves).toHaveCount(1)
    await button(page, 'Resign').click()
    await expect(page.getByText('Black resigned. White wins.')).toBeVisible()
    await page.getByRole('link', { name: 'Review this game' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Stockfish (Casual) – You')
    await expect(page.getByText('Result: 1-0.')).toBeVisible()
  })
})

test.describe('analysis', () => {
  test('evaluates, follows changes, and respects depth and line settings', async ({ page }) => {
    await openAnalysis(page)
    const status = page.getByTestId('engine-status')
    const top = page.getByRole('list', { name: 'Top moves' }).getByRole('listitem')
    await expect(status).toHaveText('Depth 16 of 16, done')
    await expect(top).toHaveCount(3)

    await page.getByLabel('Lines').fill('1')
    await page.getByLabel('Depth').fill('10')
    await expect(status).toHaveText('Depth 10 of 10, done')
    await expect(top).toHaveCount(1)

    await top.getByRole('button').click()
    await expect(
      page.getByRole('list', { name: 'Moves', exact: true }).getByRole('button'),
    ).toHaveCount(1)
    await expect(top.first()).toContainText('1…')

    await button(page, 'Pause').click()
    await expect(status).toHaveText('Paused')
    await accessible(page)
  })

  test('shows a forced mate and the end of the game', async ({ page }) => {
    await openAnalysis(page, '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16')
    const best = page.getByRole('list', { name: 'Top moves' }).getByRole('listitem').first()
    await expect(best).toContainText('M2')
    await expect(best).toContainText('Qb8+')
    for (const move of ['Qb8+', 'Nxb8', 'Rd8#']) {
      await page.getByLabel('Type a move').fill(move)
      await page.keyboard.press('Enter')
    }
    await expect(page.getByTestId('engine-status')).toHaveText('Game over')
    await expect(page.getByRole('img', { name: /White won by checkmate/ })).toBeVisible()
  })

  test('survives rapid position changes without stale results', async ({ page }) => {
    await openAnalysis(page, '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7')
    for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowLeft')
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight')
    await expect(page.getByTestId('engine-status')).toHaveText('Depth 16 of 16, done')
    // Black to move after 2.Nf3, so every suggestion must be Black's second move.
    for (const item of await page
      .getByRole('list', { name: 'Top moves' })
      .getByRole('listitem')
      .all()) {
      await expect(item).toContainText('2…')
    }
  })

  test('resets with a way back, and downloads PGN', async ({ page }) => {
    await openAnalysis(page, '1. e4 c5 2. Nf3')
    const moves = page.getByRole('list', { name: 'Moves', exact: true }).getByRole('button')
    await expect(moves).toHaveCount(3)
    await button(page, 'Reset board').click()
    await expect(moves).toHaveCount(0)
    await button(page, 'Bring it back').click()
    await expect(moves).toHaveCount(3)

    const waiting = page.waitForEvent('download')
    await button(page, 'Download PGN').click()
    const path = await (await waiting).path()
    expect(await readFile(path, 'utf8')).toContain('1. e4 c5 2. Nf3 *')
  })
})

const blunders = `[White "Ada"]
[Black "Ben"]
[Result "0-1"]

1. e4 e5 2. Qh5 Nc6 3. Qxf7+ Kxf7 4. Bc4+ Ke8 5. f3 Nf6 6. g4 d5 0-1

[White "Ben"]
[Black "Ada"]
[Result "1-0"]

1. e4 g5 2. d4 f6 3. Qh5# 1-0`

test('imports, reviews, explains and tracks games', async ({ page }) => {
  await page.goto('/#/games')
  await button(page, 'Import a PGN').click()
  await page.getByLabel('PGN file').setInputFiles({
    name: 'games.pgn',
    mimeType: 'text/plain',
    buffer: Buffer.from(blunders),
  })
  await expect(page.getByText('Found 2 games.')).toBeVisible()
  await page.getByLabel('Which player are you?').selectOption('Ada')
  await accessible(page)
  await button(page, 'Import 2 games').click()
  await expect(page.getByText('Not reviewed')).toHaveCount(2)
  await accessible(page)

  await page.getByRole('link', { name: /Ada – Ben/ }).click()
  await page.locator('label').filter({ hasText: 'Quick' }).click()
  await button(page, 'Start review').click()
  await expect(page.getByTestId('eval-graph').locator('svg').first()).toBeVisible()

  // Keys sent together, as when one is held down, must all count.
  await Promise.all(Array.from({ length: 5 }, () => page.keyboard.press('ArrowRight')))
  await expect(page).toHaveURL(/ply=5$/)
  await button(page, 'First move').click()

  await button(page, 'Go to your next mistake').click()
  const coach = page.getByRole('region', { name: 'Coach' })
  const list = page.getByRole('list', { name: 'Moves', exact: true })
  await list.getByRole('button', { name: 'Qxf7+, Blunder' }).click()
  await expect(coach).toContainText('3. Qxf7+??')
  await expect(coach).toContainText('queen')
  await expect(coach).toContainText('Better:')
  await expect(coach).toContainText('Next time:')
  await button(page, 'Show the better move').click()
  await expect(pieceOn(page, 'h5')).toHaveAttribute('data-piece', 'wQ')
  await button(page, 'Back to the move played').click()
  await expect(pieceOn(page, 'f7')).toHaveAttribute('data-piece', 'wQ')

  const practice = page.getByRole('region', { name: 'What to practice' })
  await expect(practice).toContainText('Leaving pieces to be taken')
  await accessible(page)

  // The graph moves the board.
  const graph = await page.getByTestId('eval-graph').boundingBox()
  if (!graph) throw new Error('No graph')
  await page.getByTestId('eval-graph').click({ position: { x: graph.width - 14, y: 80 } })
  await expect(page).toHaveURL(/ply=12$/)

  await page.goto('/#/')
  const progress = page.getByRole('region', { name: 'Your progress' })
  await expect(progress).toContainText(/Games reviewed1/)
  await expect(page.getByRole('region', { name: 'Recurring mistakes' })).toContainText(
    'Leaving pieces to be taken',
  )
  await page.getByRole('link', { name: /Qxf7\+/ }).click()
  await expect(coach).toContainText('Qxf7+')

  await page.goto('/#/games')
  await button(page, 'Delete Ada – Ben').click()
  await button(page, 'Delete game').click()
  await expect(page.getByRole('link', { name: /Ada – Ben/ })).toHaveCount(0)
  await expect(page.getByRole('link', { name: /Ben – Ada/ })).toBeVisible()
})

test('stops a review and explains an unreadable import', async ({ page }) => {
  await page.goto('/#/games')
  await button(page, 'Import a PGN').click()
  await page.getByLabel('Or paste a PGN').fill('1. e4 e5 2. Ke3')
  await button(page, 'Read PGN').click()
  await expect(page.getByText('“Ke3” isn’t a legal move at that point.')).toBeVisible()
  await page
    .getByLabel('Or paste a PGN')
    .fill('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7')
  await button(page, 'Read PGN').click()
  await page.getByLabel('Which player are you?').selectOption('White in every game')
  await button(page, 'Import game').click()
  await page.locator('label').filter({ hasText: 'Deep' }).click()
  await button(page, 'Start review').click()
  await expect(page.getByRole('progressbar')).toBeVisible()
  await button(page, 'Stop').click()
  await expect(button(page, 'Start review')).toBeVisible()
})
