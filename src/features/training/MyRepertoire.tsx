import { useMemo } from 'react'
import { Link } from 'react-router'
import { usePreferences } from '@/data/preferences'
import { moveLabel } from '@/domain/game'
import { leftRepertoire, type Repertoire } from '@/domain/openings'
import { Panel } from '@/ui/Panel'
import { useOwnGames } from './useTrainingData'

/** Games checked, newest first. Older ones say little about what the user knows today. */
const RECENT = 20

/** Whether the user's games follow the openings they chose to study. */
export function MyRepertoire({ repertoire }: { repertoire: Repertoire[] }) {
  const ids = usePreferences((state) => state.repertoire)
  const games = useOwnGames()
  const found = useMemo(() => {
    const chosen = repertoire.filter(({ id }) => ids.includes(id))
    const checked = (games ?? [])
      .filter(({ color }) => chosen.some(({ side }) => side === color))
      .slice(0, RECENT)
    return {
      chosen,
      checked: checked.length,
      left: checked.flatMap((game) => {
        const departure = leftRepertoire(game.startFen, game.moves, game.color, chosen)
        return departure ? [{ game, departure }] : []
      }),
    }
  }, [repertoire, ids, games])

  const { chosen, checked, left } = found
  const studied = list(chosen.map(({ title }) => title))
  return (
    <Panel title="My repertoire">
      <p className="mt-2 text-sm leading-relaxed text-muted">
        {chosen.length === 0
          ? 'Open an opening below and add it to your repertoire. Your games are then checked against its lines.'
          : checked === 0
            ? `You’re studying ${studied}. Games you play or import with those colors are checked here.`
            : left.length === 0
              ? `You never left your lines first in your last ${count(checked)} with ${studied}.`
              : `You left your lines first in ${String(left.length)} of your last ${count(checked)} with ${studied}.`}
      </p>
      {left.length > 0 && (
        <ul className="mt-2 divide-y divide-line">
          {left.slice(0, 5).map(({ game, departure }) => (
            <li key={game.id} className="py-3 text-sm leading-relaxed">
              <Link
                to={`/games/${game.id}?ply=${String(departure.index + 1)}`}
                className="font-medium text-accent underline underline-offset-4"
              >
                Against {game.opponent}
              </Link>
              : you played {moveLabel(game.startFen, departure.index)} {departure.played}. The{' '}
              {list(departure.openings)} lines play {departure.expected.join(' or ')}.
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

const count = (games: number) => (games === 1 ? 'game' : `${String(games)} games`)
const list = (titles: string[]) => new Intl.ListFormat('en-US').format(titles)
