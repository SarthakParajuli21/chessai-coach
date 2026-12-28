import { useEffect, useRef } from 'react'
import { moveNumber, type Game } from '@/domain/game'
import type { Quality } from '@/domain/review'
import { cx } from './cx'
import { qualityStyles } from './qualityStyles'

interface MoveListProps {
  game: Game
  onSelect: (ply: number) => void
  /** Quality of each move, once reviewed. */
  marks?: Quality[]
}

interface Row {
  number: number
  cells: { san: string; ply: number }[]
  startsWithBlack: boolean
}

function toRows(game: Game): Row[] {
  const rows: Row[] = []
  game.moves.forEach(({ san }, index) => {
    const { number, color } = moveNumber(game.startFen, index)
    const last = rows.at(-1)
    if (color === 'b' && last) last.cells.push({ san, ply: index + 1 })
    else rows.push({ number, cells: [{ san, ply: index + 1 }], startsWithBlack: color === 'b' })
  })
  return rows
}

export function MoveList({ game, onSelect, marks }: MoveListProps) {
  const list = useRef<HTMLOListElement>(null)

  // Scrolls the list only, never the page.
  useEffect(() => {
    const container = list.current
    const current = container?.querySelector<HTMLElement>('[aria-current]')
    if (!container) return
    if (!current) {
      container.scrollTop = 0
      return
    }
    const top = current.offsetTop - container.offsetTop
    if (top < container.scrollTop || top + 40 > container.scrollTop + container.clientHeight) {
      container.scrollTop = top - container.clientHeight / 2
    }
  }, [game.ply, game.moves.length])

  if (game.moves.length === 0) return <p className="py-2 text-sm text-muted">No moves yet.</p>

  return (
    <ol
      ref={list}
      aria-label="Moves"
      tabIndex={0}
      className="max-h-64 overflow-y-auto text-sm lg:max-h-72"
    >
      {toRows(game).map(({ number, cells, startsWithBlack }) => (
        <li key={cells[0]?.ply} className="grid grid-cols-[2.5rem_1fr_1fr] items-center">
          <span className="text-muted tabular-nums">{number}.</span>
          {startsWithBlack && <span className="px-2 text-muted">…</span>}
          {cells.map(({ san, ply }) => {
            const quality = marks?.[ply - 1]
            const style = quality && qualityStyles[quality]
            return (
              <button
                key={ply}
                type="button"
                aria-current={ply === game.ply ? 'step' : undefined}
                aria-label={style?.mark ? `${san}, ${style.label}` : undefined}
                onClick={() => {
                  onSelect(ply)
                }}
                className={cx(
                  'min-h-8 rounded px-2 text-left font-medium',
                  ply === game.ply ? 'bg-accent-soft text-accent' : 'hover:bg-sunken',
                )}
              >
                {san}
                {style?.mark && (
                  <span className={cx('ml-1 font-bold', style.text)}>{style.mark}</span>
                )}
              </button>
            )
          })}
        </li>
      ))}
    </ol>
  )
}
