import { useMemo, type ReactNode } from 'react'
import { parseFen, colorName, turnOf } from '@/domain/position'
import { forcingMoves, pawnFeatures } from '@/domain/threats'

/** What to look at before choosing a move. Read off the board, without the engine. */
export function PositionFacts({ fen }: { fen: string }) {
  const facts = useMemo(
    () =>
      parseFen(fen).ok
        ? { ...forcingMoves(fen), pawns: { w: pawnFeatures(fen, 'w'), b: pawnFeatures(fen, 'b') } }
        : null,
    [fen],
  )
  if (!facts) return null
  const { checks, captures, inDanger, pawns } = facts
  const side = colorName(turnOf(fen))
  const pawnText = (['w', 'b'] as const).flatMap((color) => {
    const { doubled, isolated, passed } = pawns[color]
    const parts = [
      doubled.length > 0 &&
        `doubled on the ${doubled.join(', ')} file${doubled.length > 1 ? 's' : ''}`,
      isolated.length > 0 && `isolated on ${isolated.join(', ')}`,
      passed.length > 0 && `passed on ${passed.join(', ')}`,
    ].filter(Boolean)
    return parts.length > 0 ? [`${colorName(color)}: ${parts.join('; ')}.`] : []
  })
  return (
    <>
      <dl className="mt-3 divide-y divide-line text-sm">
        <Fact name={`Checks for ${side}`}>{checks.join(', ') || 'None'}</Fact>
        <Fact name={`Captures for ${side}`}>{captures.join(', ') || 'None'}</Fact>
        <Fact name={`${side}’s pieces under threat`}>{inDanger.join(', ') || 'None'}</Fact>
        <Fact name="Pawns">
          {pawnText.length > 0
            ? pawnText.map((text) => (
                <span key={text} className="block">
                  {text}
                </span>
              ))
            : 'No doubled, isolated or passed pawns'}
        </Fact>
      </dl>
      <p className="mt-3 text-xs leading-relaxed text-muted">
        Read off the board, not judged by the engine. Under threat means attacked while undefended,
        or attacked by something worth less.
      </p>
    </>
  )
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="py-2">
      <dt className="text-muted">{name}</dt>
      <dd className="mt-0.5 leading-relaxed">{children}</dd>
    </div>
  )
}
