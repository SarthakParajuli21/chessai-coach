import { usePreferences } from '@/data/preferences'
import { Button } from '@/ui/Button'

export function FairPlayNotice() {
  const { fairPlayAcknowledged, acknowledgeFairPlay } = usePreferences()
  if (fairPlayAcknowledged) return null

  return (
    <section
      aria-label="Fair play"
      className="mb-8 flex flex-col gap-4 rounded-xl bg-clock-soft p-5 sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="max-w-2xl text-sm leading-relaxed">
        <strong className="text-clock">Keep it to practice.</strong> Use this app for your own
        games, study and finished games. Using an engine during a rated or live game against someone
        else is cheating.
      </p>
      <Button variant="secondary" className="shrink-0" onClick={acknowledgeFairPlay}>
        I understand
      </Button>
    </section>
  )
}
