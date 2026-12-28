import type { LucideIcon } from 'lucide-react'

interface IconButtonProps {
  icon: LucideIcon
  label: string
  onClick: () => void
  disabled?: boolean
}

export function IconButton({ icon: Icon, label, onClick, disabled = false }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="grid min-h-11 min-w-11 flex-1 place-items-center rounded-lg border border-line bg-surface text-ink transition-colors hover:bg-sunken disabled:cursor-not-allowed disabled:opacity-40"
    >
      <Icon aria-hidden size={18} />
    </button>
  )
}
