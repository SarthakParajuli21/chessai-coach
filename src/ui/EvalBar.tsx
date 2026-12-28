import type { Color } from 'chess.js'
import { describeScore, formatScore, winChance, type Score } from '@/domain/evaluation'
import { cx } from './cx'

/** Shows who stands better. The light part is White's share. */
export function EvalBar({ score, orientation }: { score: Score | null; orientation: Color }) {
  const white = score ? winChance(score) : 50
  return (
    <div
      role="img"
      aria-label={
        score ? `Evaluation ${formatScore(score)}. ${describeScore(score)}.` : 'No evaluation yet'
      }
      className={cx(
        'flex w-4 shrink-0 overflow-hidden rounded border border-line bg-[#2b322e] sm:w-5',
        orientation === 'w' ? 'flex-col-reverse' : 'flex-col',
      )}
    >
      <div
        className="w-full bg-[#fbfaf4] transition-[height] duration-300"
        style={{ height: `${String(white)}%` }}
      />
    </div>
  )
}
