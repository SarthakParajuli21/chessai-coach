import type { ReactNode } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { GamePoint, RatingPoint, TrainingWeek } from '@/domain/stats'

const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' })
export const formatDay = (time: number) => day.format(time)

const tick = { fill: 'var(--muted)', fontSize: 12 }
const margin = { top: 10, right: 12, bottom: 0, left: 0 }

function TooltipBox({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-md">
      {children}
    </div>
  )
}

const first = (payload: readonly { payload?: unknown }[]) => payload[0]?.payload

interface GameChartProps {
  points: GamePoint[]
  label: string
}

/** Game numbers on the axis, because several games can share a day. */
const numbered = (points: GamePoint[]) => points.map((point, index) => ({ ...point, n: index + 1 }))
type Numbered = GamePoint & { n: number }

export function AccuracyChart({ points, label }: GameChartProps) {
  const lowest = Math.min(...points.map(({ accuracy }) => accuracy))
  // Starts at a round number below the worst game, so changes are visible.
  const floor = Math.max(0, Math.floor((lowest - 5) / 10) * 10)
  const step = floor < 50 ? 20 : 10
  const ticks = [100]
  while ((ticks[0] ?? 0) - step >= floor) ticks.unshift((ticks[0] ?? 0) - step)
  return (
    <div role="img" aria-label={label} className="h-56">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={numbered(points)} accessibilityLayer={false} margin={margin}>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis
            dataKey="n"
            tick={tick}
            tickLine={false}
            axisLine={{ stroke: 'var(--line)' }}
            minTickGap={24}
          />
          <YAxis
            domain={[floor, 100]}
            ticks={ticks}
            interval={0}
            tickFormatter={(value: number) => `${String(value)}%`}
            tick={tick}
            tickLine={false}
            axisLine={false}
            width={44}
          />
          <Tooltip
            cursor={{ stroke: 'var(--muted)', strokeWidth: 1 }}
            isAnimationActive={false}
            content={({ active, payload }) => {
              const point = first(payload) as Numbered | undefined
              return active && point ? (
                <TooltipBox>
                  <p className="font-semibold">{point.accuracy.toFixed(1)}%</p>
                  <p className="text-muted">
                    Against {point.opponent}, {formatDay(point.playedAt)}
                  </p>
                </TooltipBox>
              ) : null
            }}
          />
          <Line
            dataKey="accuracy"
            type="linear"
            stroke="var(--series-1)"
            strokeWidth={2}
            isAnimationActive={false}
            dot={{ r: 4, fill: 'var(--series-1)', stroke: 'var(--surface)', strokeWidth: 2 }}
            activeDot={{ r: 5, stroke: 'var(--surface)', strokeWidth: 2 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

const singular = { blunders: 'blunder', mistakes: 'mistake', inaccuracies: 'inaccuracy' }

export function MistakeChart({
  points,
  label,
  pick,
  color,
  max,
}: GameChartProps & {
  pick: 'blunders' | 'mistakes' | 'inaccuracies'
  color: string
  max: number
}) {
  return (
    <div role="img" aria-label={label} className="h-40">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={numbered(points)} accessibilityLayer={false} margin={margin}>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis
            dataKey="n"
            tick={tick}
            tickLine={false}
            axisLine={{ stroke: 'var(--line)' }}
            minTickGap={24}
          />
          <YAxis
            domain={[0, Math.max(1, max)]}
            allowDecimals={false}
            tickCount={4}
            tick={tick}
            tickLine={false}
            axisLine={false}
            width={28}
          />
          <Tooltip
            cursor={{ fill: 'var(--sunken)' }}
            isAnimationActive={false}
            content={({ active, payload }) => {
              const point = first(payload) as Numbered | undefined
              return active && point ? (
                <TooltipBox>
                  <p className="font-semibold">
                    {point[pick]} {point[pick] === 1 ? singular[pick] : pick}
                  </p>
                  <p className="text-muted">
                    Against {point.opponent}, {formatDay(point.playedAt)}
                  </p>
                </TooltipBox>
              ) : null
            }}
          />
          <Bar
            dataKey={pick}
            fill={color}
            maxBarSize={24}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function RatingChart({ history, label }: { history: RatingPoint[]; label: string }) {
  const ratings = history.map(({ rating }) => rating)
  const low = Math.floor((Math.min(...ratings) - 20) / 100) * 100
  const high = Math.ceil((Math.max(...ratings) + 20) / 100) * 100
  const step = 100 * Math.ceil((high - low) / 500)
  const ticks = Array.from(
    { length: Math.floor((high - low) / step) + 1 },
    (_, i) => low + i * step,
  )
  return (
    <div role="img" aria-label={label} className="h-52">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={history} accessibilityLayer={false} margin={margin}>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis
            dataKey="n"
            tick={tick}
            tickLine={false}
            axisLine={{ stroke: 'var(--line)' }}
            minTickGap={24}
          />
          <YAxis
            domain={[low, high]}
            ticks={ticks}
            interval={0}
            tick={tick}
            tickLine={false}
            axisLine={false}
            width={44}
          />
          <Tooltip
            cursor={{ stroke: 'var(--muted)', strokeWidth: 1 }}
            isAnimationActive={false}
            content={({ active, payload }) => {
              const point = first(payload) as RatingPoint | undefined
              return active && point ? (
                <TooltipBox>
                  <p className="font-semibold">{point.rating}</p>
                  <p className="text-muted">
                    Puzzle {point.n}, {formatDay(point.createdAt)}
                  </p>
                </TooltipBox>
              ) : null
            }}
          />
          <Line
            dataKey="rating"
            type="linear"
            stroke="var(--series-1)"
            strokeWidth={2}
            isAnimationActive={false}
            dot={false}
            activeDot={{ r: 5, stroke: 'var(--surface)', strokeWidth: 2 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

export const trainingSeries = [
  { key: 'tactics', name: 'Tactics', color: 'var(--series-1)' },
  { key: 'opening', name: 'Openings', color: 'var(--series-2)' },
  { key: 'endgame', name: 'Endgames', color: 'var(--series-3)' },
] as const

export function TrainingChart({ weeks, label }: { weeks: TrainingWeek[]; label: string }) {
  return (
    <>
      <ul aria-label="Legend" className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
        {trainingSeries.map(({ key, name, color }) => (
          <li key={key} className="flex items-center gap-2">
            <span aria-hidden className="size-3 rounded-sm" style={{ background: color }} />
            {name}
          </li>
        ))}
      </ul>
      <div role="img" aria-label={label} className="mt-3 h-52">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={weeks} accessibilityLayer={false} margin={margin}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis
              dataKey="start"
              tickFormatter={formatDay}
              tick={tick}
              tickLine={false}
              axisLine={{ stroke: 'var(--line)' }}
              minTickGap={12}
            />
            <YAxis allowDecimals={false} tick={tick} tickLine={false} axisLine={false} width={32} />
            <Tooltip
              cursor={{ fill: 'var(--sunken)' }}
              isAnimationActive={false}
              content={({ active, payload }) => {
                const week = first(payload) as TrainingWeek | undefined
                return active && week ? (
                  <TooltipBox>
                    <p className="font-semibold">Week of {formatDay(week.start)}</p>
                    {trainingSeries.map(({ key, name }) => (
                      <p key={key} className="text-muted">
                        {name}: {week[key]}
                      </p>
                    ))}
                  </TooltipBox>
                ) : null
              }}
            />
            {trainingSeries.map(({ key, color }) => (
              <Bar
                key={key}
                dataKey={key}
                stackId="training"
                fill={color}
                stroke="var(--surface)"
                strokeWidth={1}
                maxBarSize={36}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </>
  )
}
