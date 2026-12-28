import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, ArrowUpDown } from 'lucide-react'
import { useEffect, useEffectEvent } from 'react'
import { IconButton } from './IconButton'

interface NavigationProps {
  ply: number
  total: number
  onGoTo: (ply: number) => void
  /**
   * Moves relative to the current position. Read that position when called, not from the last
   * render: held-down arrow keys arrive faster than the page redraws.
   */
  onStep: (change: 1 | -1) => void
  onFlip: () => void
}

/** Steps through a game with buttons or the left and right arrow keys. */
export function Navigation({ ply, total, onGoTo, onStep, onFlip }: NavigationProps) {
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    const target = event.target
    if (
      target instanceof HTMLElement &&
      target.closest('input, textarea, select, dialog, [role="application"]')
    ) {
      return
    }
    if (event.key === 'ArrowLeft') onStep(-1)
    if (event.key === 'ArrowRight') onStep(1)
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      onKey(event)
    }
    window.addEventListener('keydown', listener)
    return () => {
      window.removeEventListener('keydown', listener)
    }
  }, [])

  const step = (change: 1 | -1) => () => {
    onStep(change)
  }
  const go = (target: number) => () => {
    onGoTo(target)
  }
  return (
    <div role="group" aria-label="Move through the game" className="flex gap-2">
      <IconButton icon={ChevronFirst} label="First move" onClick={go(0)} disabled={ply === 0} />
      <IconButton
        icon={ChevronLeft}
        label="Previous move"
        onClick={step(-1)}
        disabled={ply === 0}
      />
      <IconButton
        icon={ChevronRight}
        label="Next move"
        onClick={step(1)}
        disabled={ply === total}
      />
      <IconButton
        icon={ChevronLast}
        label="Last move"
        onClick={go(total)}
        disabled={ply === total}
      />
      <IconButton icon={ArrowUpDown} label="Flip board" onClick={onFlip} />
    </div>
  )
}
