import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createHashRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { routes } from '@/app/routes'
import { applyTheme, usePreferences } from '@/data/preferences'
import { registerOffline } from '@/data/offline'
import './index.css'

registerOffline()

applyTheme(usePreferences.getState().theme)
usePreferences.subscribe((state) => {
  applyTheme(state.theme)
})

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')

// Hash URLs work on any static host without rewrite rules.
createRoot(root).render(
  <StrictMode>
    <RouterProvider router={createHashRouter(routes)} />
  </StrictMode>,
)
