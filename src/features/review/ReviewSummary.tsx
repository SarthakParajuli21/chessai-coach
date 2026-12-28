import type { SavedGame, SavedReview } from '@/data/db'
import { phaseAccuracy, summarize, type Quality } from '@/domain/review'
import { cx } from '@/ui/cx'
import { qualityStyles } from '@/ui/qualityStyles'

const shown: Quality[] = ['best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder']

export function ReviewSummary({ game, review }: { game: SavedGame; review: SavedReview }) {
  const sides = [summarize(review.moves, 'w'), summarize(review.moves, 'b')]
  const phases = [phaseAccuracy(review.moves, 'w'), phaseAccuracy(review.moves, 'b')]
  const cell = 'py-1.5 pl-3 text-right tabular-nums'
  return (
    <table className="mt-3 w-full text-sm">
      <thead>
        <tr>
          <td />
          {[game.white, game.black].map((name, index) => (
            <th
              key={index}
              scope="col"
              className="max-w-24 truncate py-1.5 pl-3 text-right font-medium"
              title={name}
            >
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        <tr>
          <th scope="row" className="py-1.5 text-left font-medium">
            Accuracy
          </th>
          {sides.map(({ accuracy }, index) => (
            <td key={index} className={cx(cell, 'text-lg font-semibold')}>
              {accuracy === null ? '–' : `${accuracy.toFixed(1)}%`}
            </td>
          ))}
        </tr>
        {shown.map((quality) => (
          <tr key={quality}>
            <th scope="row" className="py-1.5 text-left font-normal">
              {qualityStyles[quality].label}
              {qualityStyles[quality].mark && (
                <span className={cx('ml-1.5 font-bold', qualityStyles[quality].text)}>
                  {qualityStyles[quality].mark}
                </span>
              )}
            </th>
            {sides.map(({ counts }, index) => (
              <td key={index} className={cell}>
                {counts[quality]}
              </td>
            ))}
          </tr>
        ))}
        <tr>
          <th scope="row" className="py-1.5 text-left font-normal">
            Missed wins
          </th>
          {sides.map(({ missedWins }, index) => (
            <td key={index} className={cell}>
              {missedWins}
            </td>
          ))}
        </tr>
        <tr>
          <th scope="row" className="py-1.5 text-left font-normal">
            Only good moves found
          </th>
          {sides.map(({ onlyMoves }, index) => (
            <td key={index} className={cell}>
              {onlyMoves}
            </td>
          ))}
        </tr>
        {(['opening', 'middlegame', 'endgame'] as const).map(
          (phase) =>
            phases.some((side) => side[phase] !== null) && (
              <tr key={phase}>
                <th scope="row" className="py-1.5 text-left font-normal">
                  Accuracy in the {phase}
                </th>
                {phases.map((side, index) => (
                  <td key={index} className={cell}>
                    {side[phase] === null ? '–' : `${side[phase].toFixed(1)}%`}
                  </td>
                ))}
              </tr>
            ),
        )}
      </tbody>
    </table>
  )
}
