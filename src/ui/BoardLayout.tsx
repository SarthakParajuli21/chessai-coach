import type { ReactNode } from 'react'

interface BoardLayoutProps {
  board: ReactNode
  /** Goes under the board on wide screens, and after everything else on small ones. */
  below?: ReactNode
  children: ReactNode
}

/** Board beside a column of panels, stacked on small screens. */
export function BoardLayout({ board, below, children }: BoardLayoutProps) {
  const column = 'mx-auto flex w-full max-w-[calc(100dvh-11rem)] min-w-0 flex-col max-lg:max-w-xl'
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_1fr]">
      <div className={`${column} gap-3`}>{board}</div>
      <div className="mx-auto flex w-full min-w-0 flex-col gap-4 max-lg:max-w-xl lg:row-span-2">
        {children}
      </div>
      {below && <div className={`${column} gap-4`}>{below}</div>}
    </div>
  )
}
