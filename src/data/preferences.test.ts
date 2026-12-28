import { beforeEach, expect, it } from 'vitest'
import { applyTheme, usePreferences } from './preferences'

const key = 'chessai-preferences'

beforeEach(() => {
  usePreferences.setState(usePreferences.getInitialState())
})

it('restores saved preferences', async () => {
  localStorage.setItem(
    key,
    JSON.stringify({ state: { theme: 'dark', fairPlayAcknowledged: true }, version: 0 }),
  )
  await usePreferences.persist.rehydrate()
  expect(usePreferences.getState()).toMatchObject({ theme: 'dark', fairPlayAcknowledged: true })
})

it('replaces an invalid saved value and keeps the valid ones', async () => {
  localStorage.setItem(
    key,
    JSON.stringify({ state: { theme: 'neon', fairPlayAcknowledged: true }, version: 0 }),
  )
  await usePreferences.persist.rehydrate()
  expect(usePreferences.getState()).toMatchObject({ theme: 'system', fairPlayAcknowledged: true })
})

it('sets the theme attribute, and removes it for the system theme', () => {
  applyTheme('dark')
  expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
  applyTheme('system')
  expect(document.documentElement).not.toHaveAttribute('data-theme')
})
