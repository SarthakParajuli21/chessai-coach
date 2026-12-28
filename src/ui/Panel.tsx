import { useId, type ReactNode } from 'react'
import { cx } from './cx'

interface PanelProps {
  title: string
  className?: string
  children: ReactNode
}

export function Panel({ title, className, children }: PanelProps) {
  const id = useId()
  return (
    <section
      aria-labelledby={id}
      className={cx('rounded-xl border border-line bg-surface p-5 sm:p-6', className)}
    >
      <h2 id={id} className="text-lg font-semibold tracking-tight">
        {title}
      </h2>
      {children}
    </section>
  )
}
