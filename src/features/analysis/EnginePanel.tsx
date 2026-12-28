import { usePreferences } from '@/data/preferences'
import { depthRange, lineRange, useAnalysisSession } from '@/data/sessions'
import { explainRecommendation, lineToSan } from '@/domain/coaching'
import { describeScore, formatScore, winChanceFor, type Score } from '@/domain/evaluation'
import { moveLabel } from '@/domain/game'
import { colorName, opposite, turnOf } from '@/domain/position'
import { SETTLED_DEPTH, type LiveAnalysis } from '@/engine/useEngine'
import { ENGINE_NAME } from '@/engine/stockfish'
import { Button } from '@/ui/Button'
import { Panel } from '@/ui/Panel'

interface EnginePanelProps {
  fen: string
  startFen: string
  ply: number
  analysis: LiveAnalysis
  enabled: boolean
  onToggle: (enabled: boolean) => void
  ending: string | null
  onPlay: (uci: string) => void
}

export function EnginePanel({
  fen,
  startFen,
  ply,
  analysis,
  enabled,
  onToggle,
  ending,
  onPlay,
}: EnginePanelProps) {
  const { fairPlayAcknowledged, acknowledgeFairPlay, coachLevel } = usePreferences()
  const { depth, lines, setDepth, setLines } = useAnalysisSession()
  const { update, running, error, previous, restart } = analysis

  if (!fairPlayAcknowledged) {
    return (
      <Panel title="Before you use the engine">
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Analysis is for study and finished games. Using an engine during a rated or live game
          against another person is cheating.
        </p>
        <Button className="mt-4" onClick={acknowledgeFairPlay}>
          I understand, turn it on
        </Button>
      </Panel>
    )
  }

  const best = update?.lines[0]
  // Early depths change their mind too often to be worth reading.
  const settled = update && (!running || update.depth >= SETTLED_DEPTH)
  return (
    <Panel title="Engine">
      <div className="mt-1 flex items-center justify-between gap-3">
        <p className="text-sm text-muted" data-testid="engine-status">
          {!enabled
            ? 'Paused'
            : ending
              ? 'Game over'
              : error
                ? 'Stopped'
                : update
                  ? `Depth ${String(update.depth)} of ${String(depth)}${running ? '' : ', done'}`
                  : 'Starting…'}
        </p>
        <Button
          variant="secondary"
          aria-pressed={enabled}
          onClick={() => {
            onToggle(!enabled)
          }}
        >
          {enabled ? 'Pause' : 'Analyze'}
        </Button>
      </div>

      {error && (
        <p role="alert" className="mt-3 text-sm text-blunder">
          {error} Restart it to try again.
        </p>
      )}
      {ending && <p className="mt-3 text-sm">{ending}</p>}
      {best && !ending && <p className="mt-3 text-sm font-medium">{describeScore(best.score)}.</p>}
      {settled && best && previous && !ending && (
        <p data-testid="evaluation-change" className="mt-2 text-sm leading-relaxed text-muted">
          {describeChange(previous, best.score, opposite(turnOf(fen)))}
        </p>
      )}
      {settled && !ending && (
        <p data-testid="recommendation" className="mt-2 text-sm leading-relaxed">
          {explainRecommendation(fen, update.lines, coachLevel)}
        </p>
      )}

      {!ending && enabled && (
        <ol aria-label="Top moves" className="mt-3 divide-y divide-line border-y border-line">
          {update?.lines.map((line, rank) => {
            const [first, ...rest] = lineToSan(fen, line.pv, 8)
            const uci = line.pv[0]
            if (!first || !uci) return null
            return (
              <li key={rank} className="flex gap-3 py-2.5 text-sm">
                <span className="w-14 shrink-0 pt-0.5 font-semibold tabular-nums">
                  {formatScore(line.score)}
                </span>
                <span className="min-w-0 leading-relaxed">
                  <button
                    type="button"
                    onClick={() => {
                      onPlay(uci)
                    }}
                    className="font-semibold text-accent underline underline-offset-4"
                  >
                    {moveLabel(startFen, ply)} {first}
                  </button>{' '}
                  <span className="text-muted">{rest.join(' ')}</span>
                </span>
              </li>
            )
          })}
        </ol>
      )}

      <div className="mt-4 grid grid-cols-2 gap-4">
        <Slider label="Depth" value={depth} range={depthRange} onChange={setDepth} />
        <Slider label="Lines" value={lines} range={lineRange} onChange={setLines} />
      </div>
      {enabled && !ending && (
        <Button variant="secondary" className="mt-3 w-full" onClick={restart}>
          Restart engine
        </Button>
      )}
      <p className="mt-3 text-xs text-muted">
        {ENGINE_NAME}, running on this device
        {update && enabled
          ? `, ${Math.round(update.nodesPerSecond / 1000).toLocaleString()}k positions a second`
          : ''}
        .
      </p>
    </Panel>
  )
}

/** What the last move did to the winning chances of the side that played it. */
function describeChange(before: Score, after: Score, mover: 'w' | 'b') {
  const change = Math.round(winChanceFor(after, mover) - winChanceFor(before, mover))
  const scores = `${formatScore(before)} to ${formatScore(after)}`
  const points = `${String(Math.abs(change))} percentage ${Math.abs(change) === 1 ? 'point' : 'points'}`
  if (change === 0) return `The last move kept the balance (${scores}).`
  return change < 0
    ? `The last move cost ${colorName(mover)} ${points} of winning chances (${scores}).`
    : `The last move turned out ${points} better for ${colorName(mover)} than the engine first thought (${scores}).`
}

interface SliderProps {
  label: string
  value: number
  range: { min: number; max: number }
  onChange: (value: number) => void
}

function Slider({ label, value, range, onChange }: SliderProps) {
  return (
    <label className="text-sm">
      <span className="flex justify-between font-medium">
        {label}
        <span className="tabular-nums">{value}</span>
      </span>
      <input
        type="range"
        min={range.min}
        max={range.max}
        value={value}
        onChange={(event) => {
          onChange(Number(event.target.value))
        }}
        className="mt-2 h-6 w-full accent-(--accent)"
      />
    </label>
  )
}
