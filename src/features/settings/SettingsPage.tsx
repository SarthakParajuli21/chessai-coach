import { Monitor, Moon, Sun } from 'lucide-react'
import { usePreferences, type Theme } from '@/data/preferences'
import { CoachLevelChoice } from '@/features/review/CoachLevelChoice'
import { Page } from '@/ui/Page'
import { Panel } from '@/ui/Panel'
import { DataPanel } from './DataPanel'

const themeOptions = [
  { value: 'system', label: 'System', icon: Monitor },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
] satisfies { value: Theme; label: string; icon: unknown }[]

export function SettingsPage() {
  const { theme, setTheme } = usePreferences()

  return (
    <Page title="Settings">
      <div className="flex max-w-2xl flex-col gap-6">
        <Panel title="Appearance">
          <fieldset className="mt-4">
            <legend className="mb-3 text-sm text-muted">Theme</legend>
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              {themeOptions.map(({ value, label, icon: Icon }) => (
                <label
                  key={value}
                  className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-line px-2 text-sm font-medium has-checked:border-accent has-checked:bg-accent-soft has-checked:text-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
                >
                  <input
                    type="radio"
                    name="theme"
                    value={value}
                    checked={theme === value}
                    onChange={() => {
                      setTheme(value)
                    }}
                    className="sr-only"
                  />
                  <Icon aria-hidden size={16} />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
        </Panel>

        <Panel title="Coach">
          <p className="mt-2 mb-4 text-sm leading-relaxed text-muted">
            Changes how moves are explained. The engine’s verdicts stay the same.
          </p>
          <CoachLevelChoice legend="Explain moves for" described />
        </Panel>

        <Panel title="Fair play">
          <p className="mt-2 text-sm leading-relaxed text-muted">
            ChessAI Coach is for private practice, study and finished games. It doesn’t connect to
            chess sites or read your screen. Don’t use an engine during a rated or live game against
            another person.
          </p>
        </Panel>

        <DataPanel />

        <Panel title="About">
          <p className="mt-2 text-sm leading-relaxed text-muted">
            ChessAI Coach is free software under the GNU General Public License, version 3 or later.
            Its engine is{' '}
            <a
              className="font-medium text-accent underline underline-offset-4"
              href="https://github.com/nmrugg/stockfish.js"
            >
              Stockfish.js
            </a>
            , under the same license, and runs on this device. Practice puzzles and opening names
            come from{' '}
            <a
              className="font-medium text-accent underline underline-offset-4"
              href="https://database.lichess.org/"
            >
              Lichess
            </a>
            , which has released them into the public domain.
          </p>
          {import.meta.env.PROD && (
            <a
              className="mt-3 inline-block text-sm font-medium text-accent underline underline-offset-4"
              href="./licenses.md"
            >
              Licenses of the libraries used
            </a>
          )}
        </Panel>
      </div>
    </Page>
  )
}
