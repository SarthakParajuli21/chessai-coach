import type { Theme } from './coaching'
import { motifInfo, type Motif } from './motifs'
import { familyOf, type Repertoire } from './openings'
import type { OpeningRecord } from './stats'
import type { Weakness } from './review'
import type { Attempt, TrainingKind } from './training'

export type PlanTask =
  | { type: 'review' }
  | { type: 'tactics'; motif: Motif | null }
  | { type: 'opening'; openingId: string }
  | { type: 'endgame' }

export interface PlanItem {
  task: PlanTask
  title: string
  /** Why it is in the plan, with the numbers behind it. */
  reason: string
  target: number
}

export interface WeeklyPlan {
  /** Monday, local time. */
  week: number
  items: PlanItem[]
  /** False when there was nothing to base it on yet. */
  personal: boolean
}

interface Evidence {
  gamesReviewed: number
  weaknesses: Weakness[]
  openings: OpeningRecord[]
  repertoire: Pick<Repertoire, 'id' | 'family' | 'title' | 'side'>[]
  /** Openings the user chose to study, with how many of their lines they know. */
  studying?: { id: string; title: string; known: number; lines: number }[]
  effort?: Effort
}

const efforts = { light: 0.5, regular: 1, intense: 2 } as const
type Effort = keyof typeof efforts

const themeMotif: Partial<Record<Theme, Motif>> = {
  'allowed-mate': 'mate',
  'missed-mate': 'mate',
  'hanging-piece': 'hanging-piece',
  fork: 'fork',
  pin: 'pin',
  skewer: 'skewer',
  'discovered-attack': 'discovered-attack',
}
const tacticalThemes = new Set<Theme>([
  ...(Object.keys(themeMotif) as Theme[]),
  'lost-material',
  'missed-material',
])

/** Where to practice against a weakness, or null when no exercise fits. */
export function trainingFor(theme: Theme): string | null {
  const motif = themeMotif[theme]
  if (motif) return `/training/tactics?theme=${motif}`
  if (tacticalThemes.has(theme)) return '/training/tactics'
  if (theme === 'opening') return '/training/openings'
  if (theme === 'endgame') return '/training/endgames'
  return null
}

/** The motif behind the user's costliest tactical weakness. */
export const weakestMotif = (weaknesses: Weakness[]): Motif | null =>
  weaknesses.flatMap(({ theme }) => themeMotif[theme] ?? [])[0] ?? null

const times = (count: number) =>
  count === 1 ? 'once' : count === 2 ? 'twice' : `${String(count)} times`
const inGames = (games: number) => (games === 1 ? 'one game' : `${String(games)} games`)
const points = (value: number) =>
  `${String(Math.round(value))} percentage ${Math.round(value) === 1 ? 'point' : 'points'}`

const puzzleTitle = (motif: Motif) => `Puzzles: ${motifInfo[motif].name.toLowerCase()}`

/** Builds a week of practice from what the reviews show. */
export function makePlan(week: number, evidence: Evidence): WeeklyPlan {
  const { gamesReviewed, weaknesses, openings, repertoire, studying = [] } = evidence
  const scale = efforts[evidence.effort ?? 'regular']
  const items: PlanItem[] = [
    {
      task: { type: 'review' },
      title: 'Play and review games',
      reason:
        gamesReviewed === 0
          ? 'The coach has no games of yours to learn from yet.'
          : gamesReviewed < 5
            ? `Only ${inGames(gamesReviewed)} reviewed so far, so the patterns below are early signs.`
            : 'New games show whether the practice is working.',
      target: 2,
    },
  ]

  const tactical = weaknesses.filter(({ theme }) => tacticalThemes.has(theme))
  const [worst] = tactical
  const motif = worst ? (themeMotif[worst.theme] ?? null) : null
  if (worst) {
    items.push({
      task: { type: 'tactics', motif },
      title: motif ? puzzleTitle(motif) : 'Tactics puzzles',
      reason: `This kind of mistake came up ${times(worst.count)} in ${inGames(worst.games)} and gave away ${points(worst.cost / worst.count)} of winning chances${worst.count > 1 ? ' each time, on average' : ''}.`,
      target: 10,
    })
    const next = tactical
      .map(({ theme }) => themeMotif[theme])
      .find((candidate) => candidate && candidate !== motif)
    const second = tactical.find(({ theme }) => next && themeMotif[theme] === next)
    if (next && second) {
      items.push({
        task: { type: 'tactics', motif: next },
        title: puzzleTitle(next),
        reason: `This came up ${times(second.count)} in ${inGames(second.games)}.`,
        target: 5,
      })
    }
  } else {
    items.push({
      task: { type: 'tactics', motif: null },
      title: 'Tactics puzzles',
      reason:
        gamesReviewed === 0
          ? 'A mixed set, to find your level.'
          : 'No tactical weakness stands out in your reviewed games, so this is a mixed set.',
      target: 10,
    })
  }

  const played = openings.flatMap((record) => {
    const opening = repertoire.find(
      ({ family, side }) => familyOf(family) === record.family && side === record.color,
    )
    return opening && record.games >= 2 && record.loss >= 5 ? [{ opening, record }] : []
  })[0]
  if (played) {
    items.push({
      task: { type: 'opening', openingId: played.opening.id },
      title: `${played.opening.title} lines`,
      reason: `You gave away ${points(played.record.loss)} of winning chances in the first ten moves, on average over ${inGames(played.record.games)}.`,
      target: 3,
    })
  }

  const unfinished = studying.find(({ known, lines }) => known < lines)
  if (!played && unfinished) {
    items.push({
      task: { type: 'opening', openingId: unfinished.id },
      title: `${unfinished.title} lines`,
      reason: `It’s in your repertoire, and you know ${String(unfinished.known)} of its ${String(unfinished.lines)} lines.`,
      target: 3,
    })
  }

  const endgame = weaknesses.find(({ theme }) => theme === 'endgame')
  if (endgame || gamesReviewed === 0) {
    items.push({
      task: { type: 'endgame' },
      title: 'Endgames',
      reason: endgame
        ? `You slipped in endgames ${times(endgame.count)} in ${inGames(endgame.games)}.`
        : 'The basic wins come up in every kind of game.',
      target: 2,
    })
  }
  return {
    week,
    items: items.map((item) => ({ ...item, target: Math.max(1, Math.round(item.target * scale)) })),
    personal: gamesReviewed > 0,
  }
}

export function planLink(task: PlanTask): string {
  switch (task.type) {
    case 'review':
      return '/play'
    case 'tactics':
      return task.motif ? `/training/tactics?theme=${task.motif}` : '/training/tactics'
    case 'opening':
      return `/training/openings/${task.openingId}`
    case 'endgame':
      return '/training/endgames'
  }
}

/** How much of an item was really done this week. Only solved exercises count. */
export function planProgress(
  { task }: PlanItem,
  done: { reviews: number; attempts: Attempt[] },
): number {
  if (task.type === 'review') return done.reviews
  const kind: TrainingKind = task.type
  return done.attempts.filter(
    (attempt) =>
      attempt.kind === kind &&
      attempt.solved &&
      (task.type !== 'tactics' || !task.motif || attempt.motifs.includes(task.motif)) &&
      (task.type !== 'opening' || attempt.itemId.startsWith(`${task.openingId}:`)),
  ).length
}
