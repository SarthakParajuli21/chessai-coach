import { useLiveQuery } from 'dexie-react-hooks'
import { Check } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { db } from '@/data/db'
import { usePreferences } from '@/data/preferences'
import { ownReviews } from '@/data/progress'
import { ensurePlan } from '@/data/training'
import { planLink, planProgress } from '@/domain/plan'
import { weekStart } from '@/domain/training'
import { Button } from '@/ui/Button'
import { Choice } from '@/ui/Choice'
import { Panel } from '@/ui/Panel'

/** This week's practice, with progress counted from what was really done. */
export function PlanPanel() {
  const { effort, setEffort } = usePreferences()
  const [failed, setFailed] = useState(false)
  const [week] = useState(() => weekStart(Date.now()))
  const refresh = (renew: boolean) => {
    ensurePlan(Date.now(), renew).catch(() => {
      setFailed(true)
    })
  }
  useEffect(() => {
    ensurePlan().catch(() => {
      setFailed(true)
    })
  }, [])
  const data = useLiveQuery(async () => {
    const [plan, games, reviews, attempts] = await Promise.all([
      db.plans.get(week),
      db.games.toArray(),
      db.reviews.toArray(),
      db.attempts.where('createdAt').aboveOrEqual(week).toArray(),
    ])
    const recent = reviews.filter(({ createdAt }) => createdAt >= week)
    return { plan, attempts, reviews: ownReviews(games, recent).length }
  }, [week])

  if (failed) {
    return (
      <Panel title="This week’s plan">
        <p role="alert" className="mt-2 text-sm text-blunder">
          The plan couldn’t be made. Your browser may be blocking storage.
        </p>
      </Panel>
    )
  }
  const plan = data?.plan
  return (
    <Panel title="This week’s plan">
      <p className="mt-2 text-sm leading-relaxed text-muted">
        {!plan
          ? 'Making a plan…'
          : plan.personal
            ? 'Based on your reviewed games.'
            : 'A general plan to start with. It becomes personal once you’ve reviewed a game of your own.'}
      </p>
      {plan && (
        <>
          <ul className="mt-2 divide-y divide-line">
            {plan.items.map((item) => {
              const done = Math.min(item.target, planProgress(item, data))
              const complete = done >= item.target
              return (
                <li key={planLink(item.task)} className="flex gap-4 py-4">
                  <div className="min-w-0 flex-1">
                    <Link
                      to={planLink(item.task)}
                      className="font-medium text-accent underline underline-offset-4"
                    >
                      {item.title}
                    </Link>
                    <p className="mt-1 text-sm leading-relaxed text-muted">{item.reason}</p>
                  </div>
                  <p className="flex shrink-0 items-start gap-1 text-sm font-medium tabular-nums">
                    {complete && <Check aria-hidden size={18} className="text-accent" />}
                    {done} of {item.target}
                    <span className="sr-only">{complete ? ', complete' : ' done'}</span>
                  </p>
                </li>
              )
            })}
          </ul>
          <details className="mt-2 border-t border-line pt-3 text-sm">
            <summary className="cursor-pointer text-muted">Change how much to practice</summary>
            <div className="mt-3">
              <Choice
                legend="Practice each week"
                name="effort"
                value={effort}
                onChange={(value) => {
                  setEffort(value)
                  refresh(true)
                }}
                options={[
                  { value: 'light', label: 'Light' },
                  { value: 'regular', label: 'Regular' },
                  { value: 'intense', label: 'Intense' },
                ]}
              />
            </div>
          </details>
          {plan.personal && (
            <Button
              variant="secondary"
              className="mt-4"
              onClick={() => {
                refresh(true)
              }}
            >
              Update from my latest games
            </Button>
          )}
        </>
      )}
    </Panel>
  )
}
