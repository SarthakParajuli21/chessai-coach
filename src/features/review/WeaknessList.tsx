import { Link } from 'react-router'
import { usePreferences } from '@/data/preferences'
import { themeInfo, type Theme } from '@/domain/coaching'
import { trainingFor } from '@/domain/plan'
import type { Weakness } from '@/domain/review'

/** Recurring mistakes with advice, most costly first. */
export function WeaknessList({ weaknesses, limit }: { weaknesses: Weakness[]; limit?: number }) {
  const level = usePreferences((state) => state.coachLevel)
  return (
    <ol className="mt-3 divide-y divide-line">
      {weaknesses.slice(0, limit).map(({ theme, count, games, example }) => (
        <li key={theme} className="py-4 last:pb-0">
          <p className="font-medium">{themeInfo[theme].title}</p>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            {themeInfo[theme].advice[level]}
          </p>
          <p className="mt-1.5 text-sm text-muted">
            {count === 1 ? 'Once' : `${String(count)} times`}
            {games > 1 && ` in ${String(games)} games`}.{' '}
            <Link
              to={`/games/${example.gameId}?ply=${String(example.ply)}`}
              className="font-medium text-accent underline underline-offset-4"
            >
              {count === 1 ? 'See' : 'Worst example:'} {example.san}
            </Link>
            <PracticeLink theme={theme} />
          </p>
        </li>
      ))}
    </ol>
  )
}

function PracticeLink({ theme }: { theme: Theme }) {
  const to = trainingFor(theme)
  if (!to) return null
  return (
    <>
      {' · '}
      <Link to={to} className="font-medium text-accent underline underline-offset-4">
        Practice this
        <span className="sr-only">: {themeInfo[theme].title}</span>
      </Link>
    </>
  )
}
