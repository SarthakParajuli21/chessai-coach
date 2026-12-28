import { useState } from 'react'
import { Button } from './Button'

export function CopyButton({ label, text }: { label: string; text: () => string }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle')
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text())
      setStatus('copied')
    } catch {
      setStatus('failed')
    }
    setTimeout(() => {
      setStatus('idle')
    }, 2000)
  }
  return (
    <Button variant="secondary" onClick={() => void copy()}>
      <span aria-live="polite">
        {status === 'copied' ? 'Copied' : status === 'failed' ? 'Couldn’t copy' : label}
      </span>
    </Button>
  )
}
