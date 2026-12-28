import { useId } from 'react'
import { usePreferences } from '@/data/preferences'
import type { CoachLevel } from '@/domain/coachLevel'
import { Choice } from '@/ui/Choice'

const options: { value: CoachLevel; label: string; description: string }[] = [
  { value: 'beginner', label: 'Beginner', description: 'Moves and terms spelled out in words.' },
  {
    value: 'intermediate',
    label: 'Intermediate',
    description: 'Chess notation, with the main idea behind each move.',
  },
  {
    value: 'advanced',
    label: 'Advanced',
    description: 'Short, with the engine’s line to check for yourself.',
  },
]

export function CoachLevelChoice({ legend, described }: { legend: string; described?: boolean }) {
  const { coachLevel, setCoachLevel } = usePreferences()
  return (
    <Choice
      legend={legend}
      name={useId()}
      value={coachLevel}
      onChange={setCoachLevel}
      columns={1}
      options={described ? options : options.map(({ value, label }) => ({ value, label }))}
    />
  )
}
