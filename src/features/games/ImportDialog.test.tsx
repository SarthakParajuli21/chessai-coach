import 'fake-indexeddb/auto'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { db } from '@/data/db'
import { ImportDialog } from './ImportDialog'

const pgn = '[White "Ada"]\n[Black "Ben"]\n\n1. e4 e5 1-0\n'

beforeEach(() => db.games.clear())

const open = () => {
  const onImported = vi.fn()
  render(<ImportDialog onClose={() => undefined} onImported={onImported} />)
  return onImported
}
const paste = (text: string) => {
  fireEvent.change(screen.getByLabelText('Or paste a PGN'), { target: { value: text } })
  fireEvent.click(screen.getByRole('button', { name: 'Read PGN' }))
}

it('saves each game once, even when the button is pressed twice', async () => {
  const onImported = open()
  paste(pgn)
  await userEvent.selectOptions(screen.getByLabelText('Which player are you?'), 'Ada')
  await userEvent.dblClick(screen.getByRole('button', { name: 'Import game' }))
  await waitFor(() => {
    expect(onImported).toHaveBeenCalledTimes(1)
  })
  expect(await db.games.toArray()).toMatchObject([{ white: 'Ada', playerColor: 'w' }])
})

it('refuses a file with too many games without reading them all', () => {
  open()
  // Every game is illegal, so the count can only come from splitting the file.
  paste('1. e5 *\n\n[White "A"]\n\n'.repeat(501))
  expect(screen.getByRole('alert')).toHaveTextContent('You can import up to 500 games at a time.')
})

it('lets the same file be chosen again after it failed', async () => {
  open()
  const field = screen.getByLabelText<HTMLInputElement>('PGN file')
  await userEvent.upload(field, new File(['1. e5 *'], 'games.pgn'))
  expect(await screen.findByText(/isn’t a legal move/)).toBeVisible()
  expect(field.files).toHaveLength(0)
})
