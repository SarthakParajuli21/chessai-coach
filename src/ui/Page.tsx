import type { ReactNode } from 'react'

interface PageProps {
  title: string
  intro?: string
  children: ReactNode
}

export function Page({ title, intro, children }: PageProps) {
  return (
    <>
      <title>{`${title} · ChessAI Coach`}</title>
      <header className="mb-8 max-w-2xl">
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        {intro && <p className="mt-2 leading-relaxed text-muted">{intro}</p>}
      </header>
      {children}
    </>
  )
}
