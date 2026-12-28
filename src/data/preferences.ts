import { z } from 'zod'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { coachLevels, type CoachLevel } from '@/domain/coachLevel'

const themes = ['system', 'light', 'dark'] as const
export type Theme = (typeof themes)[number]

const storedSchema = z.object({
  theme: z.enum(themes).catch('system'),
  fairPlayAcknowledged: z.boolean().catch(false),
  coachLevel: z.enum(coachLevels).catch('intermediate'),
  /** Openings the user has chosen to study. */
  repertoire: z.array(z.string()).catch([]),
  /** How much practice a week's plan asks for. */
  effort: z.enum(['light', 'regular', 'intense']).catch('regular'),
})

interface Preferences extends z.infer<typeof storedSchema> {
  setTheme: (theme: Theme) => void
  acknowledgeFairPlay: () => void
  setCoachLevel: (level: CoachLevel) => void
  setInRepertoire: (openingId: string, included: boolean) => void
  setEffort: (effort: 'light' | 'regular' | 'intense') => void
}

/** Small device settings. Games and training history live in IndexedDB. */
export const usePreferences = create<Preferences>()(
  persist(
    (set) => ({
      theme: 'system',
      fairPlayAcknowledged: false,
      coachLevel: 'intermediate',
      repertoire: [],
      effort: 'regular',
      setTheme: (theme) => {
        set({ theme })
      },
      acknowledgeFairPlay: () => {
        set({ fairPlayAcknowledged: true })
      },
      setCoachLevel: (coachLevel) => {
        set({ coachLevel })
      },
      setInRepertoire: (openingId, included) => {
        set(({ repertoire }) => ({
          repertoire: [
            ...repertoire.filter((id) => id !== openingId),
            ...(included ? [openingId] : []),
          ],
        }))
      },
      setEffort: (effort) => {
        set({ effort })
      },
    }),
    {
      // index.html reads this key before first paint. Keep the two in step.
      name: 'chessai-preferences',
      partialize: ({ theme, fairPlayAcknowledged, coachLevel, repertoire, effort }) => ({
        theme,
        fairPlayAcknowledged,
        coachLevel,
        repertoire,
        effort,
      }),
      merge: (stored, current) => {
        const parsed = storedSchema.safeParse(stored)
        return parsed.success ? { ...current, ...parsed.data } : current
      },
    },
  ),
)

export function applyTheme(theme: Theme) {
  if (theme === 'system') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = theme
}
