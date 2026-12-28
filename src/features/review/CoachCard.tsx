import { describeScore, formatScore, winChanceFor } from '@/domain/evaluation'
import { moveLabel } from '@/domain/game'
import { colorName } from '@/domain/position'
import { alternatives, type PositionEval, type ReviewedMove, type Weakness } from '@/domain/review'
import { Button } from '@/ui/Button'
import { cx } from '@/ui/cx'
import { PositionFacts } from './PositionFacts'
import { CoachLevelChoice } from './CoachLevelChoice'
import { qualityStyles } from '@/ui/qualityStyles'

interface CoachCardProps {
  startFen: string
  move: ReviewedMove | undefined
  /** Before and after the move. */
  previous: PositionEval | undefined
  evaluation: PositionEval | undefined
  fenBefore: string
  /** How often the user has made this kind of mistake, over all reviewed games. */
  habit: Weakness | undefined
  showingBetter: boolean
  onShowBetter: (show: boolean) => void
}

export function CoachCard({
  startFen,
  move,
  previous,
  evaluation,
  fenBefore,
  habit,
  showingBetter,
  onShowBetter,
}: CoachCardProps) {
  if (!move) {
    return (
      <section aria-label="Coach" className="rounded-xl bg-accent-soft p-5">
        <p className="text-sm leading-relaxed">
          Step through the game with the arrow keys, or pick a move below. Each one gets an
          explanation here.
        </p>
      </section>
    )
  }
  const style = qualityStyles[move.quality]
  const swing = previous &&
    evaluation && {
      before: Math.round(winChanceFor(previous.score, move.color)),
      after: Math.round(winChanceFor(evaluation.score, move.color)),
    }
  const others = alternatives(previous, fenBefore, move)
  return (
    <section aria-label="Coach" className="rounded-xl border border-line bg-surface p-5">
      <div aria-live="polite">
        <h2 className="text-lg font-semibold tracking-tight">
          {moveLabel(startFen, move.ply - 1)} {move.san}
          {style.mark && <span className={style.text}>{style.mark}</span>}
        </h2>
        <p className={cx('mt-0.5 text-sm font-semibold', style.text)}>
          {style.label}
          {move.missedWin && ', missed win'}
          {move.onlyMove && ', and the only good one'}
        </p>
        <p className="mt-3 text-sm leading-relaxed">{move.explanation.text}</p>
        {move.explanation.basis && (
          <p className="mt-1 text-sm text-muted">
            {move.explanation.basis === 'engine'
              ? 'Shown by the engine’s line.'
              : 'The engine measured the loss. The explanation is general advice, not something it proved.'}
          </p>
        )}
        {evaluation && (
          <p className="mt-2 text-sm text-muted">
            {describeScore(evaluation.score)} ({formatScore(evaluation.score)}).
            {swing &&
              (swing.before === swing.after
                ? ` ${colorName(move.color)}’s winning chances stayed at about ${String(swing.after)}%.`
                : ` ${colorName(move.color)}’s winning chances went from about ${String(swing.before)}% to ${String(swing.after)}%.`)}
          </p>
        )}
        {move.better && style.mark && (
          <p className="mt-3 text-sm">
            <span className="font-medium">Better:</span> {move.better.join(' ')}
          </p>
        )}
        {others.length > 0 && (
          <p className="mt-2 text-sm">
            <span className="font-medium">About as good as the best move:</span> {others.join(', ')}
          </p>
        )}
        {habit && habit.games > 1 && (
          <p className="mt-3 text-sm leading-relaxed">
            <span className="font-medium">A pattern:</span> you’ve made this kind of mistake{' '}
            {habit.count} times in {habit.games} reviewed games.
          </p>
        )}
        {move.explanation.tip && (
          <p className="mt-3 border-t border-line pt-3 text-sm leading-relaxed">
            <span className="font-medium">Next time:</span> {move.explanation.tip}
          </p>
        )}
      </div>
      {move.better && style.mark && (
        <Button
          variant="secondary"
          className="mt-4 w-full"
          onClick={() => {
            onShowBetter(!showingBetter)
          }}
        >
          {showingBetter ? 'Back to the move played' : 'Show the better move'}
        </Button>
      )}
      <details className="mt-4 border-t border-line pt-3 text-sm">
        <summary className="cursor-pointer text-muted">What to look at before this move</summary>
        <PositionFacts fen={fenBefore} />
      </details>
      <details className="mt-3 border-t border-line pt-3 text-sm">
        <summary className="cursor-pointer text-muted">Change how the coach explains</summary>
        <div className="mt-3">
          <CoachLevelChoice legend="Explain moves for" />
        </div>
      </details>
    </section>
  )
}
