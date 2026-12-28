import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// Integration tests run in Node, where there is no page to prepare.
if (typeof window !== 'undefined') {
  // jsdom has no scrolling; the router's ScrollRestoration calls this.
  window.scrollTo = vi.fn()

  // jsdom doesn't implement opening dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }

  afterEach(() => {
    cleanup()
    localStorage.clear()
  })
}
