import 'fake-indexeddb/auto'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, expect, it } from 'vitest'
import { usePreferences } from '@/data/preferences'
import { routes } from './routes'

function renderAt(path: string) {
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />)
}

beforeEach(() => {
  usePreferences.setState(usePreferences.getInitialState())
})

it.each([
  ['/', 'Dashboard'],
  ['/play', 'Play'],
  ['/analysis', 'Analysis'],
  ['/games', 'Games'],
  ['/training', 'Training'],
  ['/games/missing', 'Game not found'],
  ['/settings', 'Settings'],
  ['/nowhere', 'Page not found'],
])('%s shows the %s page', async (path, heading) => {
  renderAt(path)
  expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
})

it('remembers that the fair play notice was accepted', async () => {
  renderAt('/')
  await userEvent.click(await screen.findByRole('button', { name: 'I understand' }))
  expect(screen.queryByRole('region', { name: 'Fair play' })).not.toBeInTheDocument()
  expect(localStorage.getItem('chessai-preferences')).toContain('"fairPlayAcknowledged":true')
})

it('steps through the featured game and starts over', async () => {
  renderAt('/')
  const next = async () => {
    await userEvent.click(await screen.findByRole('button', { name: 'Next move' }))
  }
  await next()
  expect(screen.getByText('Qb8+')).toBeInTheDocument()
  await next()
  await next()
  expect(screen.getByText('Rd8#')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Replay' }))
  expect(screen.getByText('White to move and mate in two.')).toBeInTheDocument()
})

it('changes the theme from settings', async () => {
  renderAt('/settings')
  await userEvent.click(screen.getByRole('radio', { name: 'Dark' }))
  expect(usePreferences.getState().theme).toBe('dark')
})
