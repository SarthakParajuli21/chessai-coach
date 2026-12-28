import type { ComponentProps } from 'react'
import { Link } from 'react-router'
import { cx } from './cx'

const base =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50'

const variants = {
  primary: 'bg-accent text-on-accent hover:bg-accent-hover',
  secondary: 'border border-line bg-surface text-ink hover:bg-sunken',
}

interface Variant {
  variant?: keyof typeof variants
}

export function Button({
  variant = 'primary',
  className,
  ...props
}: ComponentProps<'button'> & Variant) {
  return <button type="button" className={cx(base, variants[variant], className)} {...props} />
}

export function ButtonLink({
  variant = 'primary',
  className,
  ...props
}: ComponentProps<typeof Link> & Variant) {
  return <Link className={cx(base, variants[variant], className)} {...props} />
}
