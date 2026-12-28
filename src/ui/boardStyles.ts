import type { CSSProperties } from 'react'

export const markStyle: CSSProperties = { boxShadow: 'inset 0 0 0 4px var(--board-mark)' }
export const selectedStyle: CSSProperties = { backgroundColor: 'var(--board-mark)' }
export const checkStyle: CSSProperties = {
  background: 'radial-gradient(circle, rgb(200 40 30 / 0.85) 30%, transparent 75%)',
}
export const targetStyle: CSSProperties = {
  backgroundImage: 'radial-gradient(circle, rgb(16 30 22 / 0.45) 17%, transparent 18%)',
}
export const captureStyle: CSSProperties = {
  backgroundImage: 'radial-gradient(circle, transparent 58%, rgb(16 30 22 / 0.45) 59%)',
}
export const cursorStyle: CSSProperties = {
  outline: '4px solid #1f5fa8',
  outlineOffset: '-4px',
}
