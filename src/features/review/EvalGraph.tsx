import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { describeScore, formatScore, winChance } from '@/domain/evaluation'
import { moveNumber } from '@/domain/game'
import type { PositionEval, ReviewedMove } from '@/domain/review'
import { cx } from '@/ui/cx'
import { qualityStyles } from '@/ui/qualityStyles'

const AXIS_WIDTH = 44
const RIGHT_MARGIN = 12

interface EvalGraphProps {
  startFen: string
  evals: PositionEval[]
  moves: ReviewedMove[]
  ply: number
  onSelect: (ply: number) => void
}

interface Point {
  ply: number
  chance: number
  label: string
  value: string
  summary: string
  move: ReviewedMove | undefined
}

function toPoints({ startFen, evals, moves }: EvalGraphProps): Point[] {
  return evals.map(({ score }, ply) => {
    const move = moves[ply - 1]
    const { number, color } = moveNumber(startFen, Math.max(0, ply - 1))
    return {
      ply,
      chance: winChance(score),
      label: move ? `${String(number)}${color === 'w' ? '.' : '…'} ${move.san}` : 'Start',
      value: formatScore(score),
      summary: describeScore(score),
      move,
    }
  })
}

/** Evenly spaced moves, always marked at the same side's move, with at most eight labels. */
function moveTicks(startFen: string, total: number) {
  const first = moveNumber(startFen, 0).color === 'w' ? 1 : 2
  const count = Math.ceil((total - first + 1) / 2)
  const step = [1, 2, 5, 10, 20, 50].find((size) => count / size <= 8) ?? 100
  const ticks: number[] = []
  for (let ply = first; ply <= total; ply += 2) {
    if (moveNumber(startFen, ply - 1).number % step === 0) ticks.push(ply)
  }
  return ticks
}

/** White's winning chances through the game. The move list holds the same information as text. */
export function EvalGraph(props: EvalGraphProps) {
  const { ply, onSelect, moves } = props
  const points = toPoints(props)
  const serious = moves.filter(({ quality }) => quality === 'mistake' || quality === 'blunder')

  return (
    <figure
      aria-label={`White’s winning chances over ${String(moves.length)} moves, with ${String(serious.length)} mistakes or blunders marked`}
    >
      {/* The chart only reports a point after hovering, which a tap doesn't do, so work it out here.
          The move list and buttons offer the same thing to keyboard users. */}
      <div
        className="h-52 cursor-pointer"
        data-testid="eval-graph"
        onClick={(event) => {
          const box = event.currentTarget.getBoundingClientRect()
          const width = box.width - AXIS_WIDTH - RIGHT_MARGIN
          const position = (event.clientX - box.left - AXIS_WIDTH) / width
          onSelect(Math.round(Math.max(0, Math.min(1, position)) * moves.length))
        }}
      >
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={points}
            accessibilityLayer={false}
            margin={{ top: 18, right: RIGHT_MARGIN, bottom: 0, left: 0 }}
          >
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis
              dataKey="ply"
              type="number"
              domain={[0, 'dataMax']}
              ticks={moveTicks(props.startFen, moves.length)}
              tickFormatter={(value: number) =>
                String(moveNumber(props.startFen, value - 1).number)
              }
              tick={{ fill: 'var(--muted)', fontSize: 12 }}
              tickLine={false}
              axisLine={{ stroke: 'var(--line)' }}
              interval={0}
            />
            <YAxis
              domain={[0, 100]}
              ticks={[0, 50, 100]}
              tickFormatter={(value: number) => `${String(value)}%`}
              tick={{ fill: 'var(--muted)', fontSize: 12 }}
              tickLine={false}
              axisLine={false}
              width={AXIS_WIDTH}
            />
            <Tooltip
              cursor={{ stroke: 'var(--muted)', strokeWidth: 1 }}
              isAnimationActive={false}
              content={({ active, payload }) => {
                const point = payload[0]?.payload as Point | undefined
                return active && point ? <GraphTooltip point={point} /> : null
              }}
            />
            <Area
              dataKey="chance"
              type="linear"
              stroke="var(--accent)"
              strokeWidth={2}
              fill="var(--accent)"
              fillOpacity={0.14}
              isAnimationActive={false}
              activeDot={{ r: 5, stroke: 'var(--surface)', strokeWidth: 2 }}
              dot={({ cx: x, cy: y, payload }: { cx?: number; cy?: number; payload?: Point }) => (
                <MistakeDot key={payload?.ply} x={x} y={y} point={payload} />
              )}
            />
            <ReferenceLine x={ply} stroke="var(--ink)" strokeWidth={1.5} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="mt-2 text-sm text-muted">
        White’s chance of winning after each move. <strong>?</strong> marks a mistake and{' '}
        <strong>??</strong> a blunder. Select a point to go there.
      </figcaption>
    </figure>
  )
}

function MistakeDot({
  x,
  y,
  point,
}: {
  x: number | undefined
  y: number | undefined
  point: Point | undefined
}) {
  const quality = point?.move?.quality
  if (x === undefined || y === undefined || (quality !== 'mistake' && quality !== 'blunder')) {
    return <g />
  }
  const color = quality === 'blunder' ? 'var(--blunder)' : 'var(--clock)'
  // White's errors are dips and Black's are peaks, so put the mark on the open side of the point.
  const below = point?.move?.color === 'w' ? y < 150 : y < 34
  const labelY = below ? y + 19 : y - 9
  return (
    <g>
      <circle cx={x} cy={y} r={4.5} fill={color} stroke="var(--surface)" strokeWidth={2} />
      <text x={x} y={labelY} textAnchor="middle" fontSize={12} fontWeight={700} fill="var(--ink)">
        {qualityStyles[quality].mark}
      </text>
    </g>
  )
}

function GraphTooltip({ point }: { point: Point }) {
  const style = point.move && qualityStyles[point.move.quality]
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-md">
      <p className="font-semibold">
        {point.value} <span className="font-normal text-muted">after {point.label}</span>
      </p>
      <p className="text-muted">{point.summary}</p>
      {style?.mark && <p className={cx('font-semibold', style.text)}>{style.label}</p>}
    </div>
  )
}
