import { useEffect, useState } from 'react'
import { backupFileName, createBackup, restoreBackup, type Restored } from '@/data/backup'
import { offlineReady } from '@/data/offline'
import { Button } from '@/ui/Button'
import { downloadText } from '@/ui/files'
import { Panel } from '@/ui/Panel'

type Status = { text: string; failed?: boolean } | null

const plural = (count: number, one: string) => `${String(count)} ${one}${count === 1 ? '' : 's'}`

function describe({ games, reviews, attempts, skipped }: Restored) {
  const added =
    games + reviews + attempts === 0
      ? 'There was nothing new to add.'
      : `Added ${plural(games, 'game')}, ${plural(reviews, 'review')} and ${plural(attempts, 'training result')}.`
  return skipped > 0 ? `${added} Left out ${plural(skipped, 'damaged item')}.` : added
}

export function DataPanel() {
  const [status, setStatus] = useState<Status>(null)
  const [busy, setBusy] = useState(false)
  const [offline, setOffline] = useState(false)
  useEffect(() => {
    void offlineReady().then(() => {
      setOffline(true)
    })
  }, [])

  const run = async (task: () => Promise<string>) => {
    setBusy(true)
    setStatus(null)
    try {
      setStatus({ text: await task() })
    } catch (error) {
      setStatus({
        text: error instanceof Error ? error.message : 'That didn’t work.',
        failed: true,
      })
    }
    setBusy(false)
  }

  return (
    <Panel title="Your data">
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Everything is saved in this browser. There is no account and nothing is uploaded, so
        clearing your browser data also clears the app’s data. Keep a backup of anything you’d miss.
      </p>
      <Button
        variant="secondary"
        className="mt-4"
        disabled={busy}
        onClick={() =>
          void run(async () => {
            downloadText(backupFileName(), await createBackup(), 'application/json')
            return 'Backup downloaded.'
          })
        }
      >
        Download a backup
      </Button>
      <label className="mt-5 block text-sm font-medium">
        Restore a backup
        <span className="mt-1 block font-normal leading-relaxed text-muted">
          Adds what’s in the file to what’s here. Nothing is deleted or replaced.
        </span>
        <input
          type="file"
          accept=".json,application/json"
          disabled={busy}
          className="mt-2 block w-full text-sm font-normal file:mr-3 file:min-h-11 file:rounded-lg file:border file:border-solid file:border-line file:bg-surface file:px-4 file:font-semibold file:text-ink"
          onChange={(event) => {
            const input = event.target
            const file = input.files?.[0]
            if (!file) return
            void run(async () => {
              try {
                return describe(await restoreBackup(await file.text()))
              } finally {
                // So the same file can be chosen again.
                input.value = ''
              }
            })
          }}
        />
      </label>
      <p
        role={status?.failed ? 'alert' : 'status'}
        className={status?.failed ? 'mt-3 text-sm text-blunder' : 'mt-3 text-sm'}
      >
        {status?.text}
      </p>
      <p className="mt-3 border-t border-line pt-4 text-sm leading-relaxed text-muted">
        {offline
          ? 'The app is stored on this device and opens without a connection. Your browser’s menu can install it like any other app.'
          : 'The app isn’t stored for offline use yet. That happens shortly after the first visit, in browsers that allow it.'}
      </p>
    </Panel>
  )
}
