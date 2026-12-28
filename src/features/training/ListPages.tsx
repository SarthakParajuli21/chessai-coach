import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import { endgames } from '@/content/endgames'
import { usePreferences } from '@/data/preferences'
import { lineId } from '@/domain/openings'
import { colorName } from '@/domain/position'
import { ButtonLink } from '@/ui/Button'
import { Page } from '@/ui/Page'
import { Panel } from '@/ui/Panel'
import { MyRepertoire } from './MyRepertoire'
import { describeProgress, useLineProgress, useRepertoire } from './useTrainingData'

interface RowProps {
  to: string
  title: string
  text: string
  note: string
  /** In the user's repertoire. */
  chosen?: boolean
}

function Row({ to, title, text, note, chosen = false }: RowProps) {
  return (
    <li>
      <Link to={to} className="group flex items-center gap-4 rounded-lg py-4">
        <span className="min-w-0 flex-1">
          <span className="block font-medium group-hover:text-accent">
            {title}
            {chosen && (
              <span className="ml-2 rounded-md bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">
                In my repertoire
              </span>
            )}
          </span>
          <span className="mt-0.5 block text-sm leading-relaxed text-muted">{text}</span>
        </span>
        <span className="shrink-0 text-right text-sm text-muted">{note}</span>
        <ChevronRight aria-hidden size={18} className="shrink-0 text-muted" />
      </Link>
    </li>
  )
}

export function OpeningsPage() {
  const repertoire = useRepertoire()
  const progress = useLineProgress()
  const chosen = usePreferences((state) => state.repertoire)
  return (
    <Page
      title="Openings"
      intro="Pick one opening for each side and learn its main lines. Lines you know come back after a few days."
    >
      <div className="grid min-h-dvh items-start gap-6 lg:grid-cols-2">
        <Panel title="Opening explorer">
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Look up any opening by its moves, and see how each one has gone in your own games.
          </p>
          <ButtonLink to="/training/openings/explorer" variant="secondary" className="mt-4">
            Open the explorer
          </ButtonLink>
        </Panel>
        {repertoire && <MyRepertoire repertoire={repertoire} />}
        {repertoire &&
          progress &&
          (['w', 'b'] as const).map((side) => (
            <Panel key={side} title={`Playing ${colorName(side)}`}>
              <ul className="mt-2 divide-y divide-line">
                {repertoire
                  .filter((opening) => opening.side === side)
                  .sort((a, b) => a.level - b.level)
                  .map((opening) => {
                    const ids = opening.lines.map((_, index) => lineId(opening, index))
                    const known = ids.filter((id) => progress.known.has(id)).length
                    const due = [...progress.due].filter((id) =>
                      id.startsWith(`${opening.id}:`),
                    ).length
                    return (
                      <Row
                        key={opening.id}
                        to={`/training/openings/${opening.id}`}
                        title={opening.title}
                        chosen={chosen.includes(opening.id)}
                        text={opening.idea}
                        note={
                          due > 0
                            ? `${String(due)} due`
                            : `${String(known)} of ${String(ids.length)} known`
                        }
                      />
                    )
                  })}
              </ul>
            </Panel>
          ))}
      </div>
    </Page>
  )
}

const levelNames = { 1: 'First steps', 2: 'Next', 3: 'Harder' }

const kindNames = {
  checkmates: 'Basic mate',
  pawns: 'Pawn ending',
  rooks: 'Rook ending',
  other: 'Minor pieces and queens',
}

export function EndgamesPage() {
  const progress = useLineProgress()
  return (
    <Page
      title="Endgames"
      intro="Play each position out against Stockfish at full strength. Start at the top; they get harder."
    >
      <div className="flex min-h-dvh max-w-2xl flex-col gap-6">
        {progress &&
          ([1, 2, 3] as const).map((level) => (
            <Panel key={level} title={levelNames[level]}>
              <ul className="mt-2 divide-y divide-line">
                {endgames
                  .filter((endgame) => endgame.level === level)
                  .map(({ id, title, goal, side, kind }) => (
                    <Row
                      key={id}
                      to={`/training/endgames/${id}`}
                      title={title}
                      text={`${kindNames[kind]}. ${goal === 'win' ? 'Win' : 'Hold the draw'} as ${colorName(side)}.`}
                      note={describeProgress(id, progress)}
                    />
                  ))}
              </ul>
            </Panel>
          ))}
      </div>
    </Page>
  )
}
