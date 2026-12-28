import {
  ChartNoAxesColumn,
  Dumbbell,
  LayoutDashboard,
  LibraryBig,
  Settings,
  Swords,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react'
import { Suspense, useRef } from 'react'
import { Link, NavLink, Outlet, ScrollRestoration } from 'react-router'
import { cx } from '@/ui/cx'
import { Logo } from '@/ui/Logo'

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
}

const primaryNav: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/play', label: 'Play', icon: Swords },
  { to: '/analysis', label: 'Analysis', icon: ChartNoAxesColumn },
  { to: '/games', label: 'Games', icon: LibraryBig },
  { to: '/training', label: 'Training', icon: Dumbbell },
  { to: '/progress', label: 'Progress', icon: TrendingUp },
]

function SidebarLink({ to, label, icon: Icon }: NavItem) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        cx(
          'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
          isActive ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-sunken hover:text-ink',
        )
      }
    >
      <Icon aria-hidden size={18} />
      {label}
    </NavLink>
  )
}

function TabLink({ to, label, icon: Icon }: NavItem) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        cx(
          'flex min-h-14 flex-col items-center justify-center gap-1 text-[0.6875rem] font-medium',
          isActive ? 'text-accent' : 'text-muted',
        )
      }
    >
      <Icon aria-hidden size={20} />
      {label}
    </NavLink>
  )
}

function HomeLink() {
  return (
    <Link to="/" className="flex items-center gap-2.5 rounded-lg font-semibold tracking-tight">
      <Logo />
      ChessAI Coach
    </Link>
  )
}

export function AppShell() {
  const main = useRef<HTMLElement>(null)

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      {/* A button, because a #main link would be read as a route by the hash router. */}
      <button
        type="button"
        onClick={() => main.current?.focus()}
        className="fixed top-3 left-3 z-50 -translate-y-20 rounded-lg bg-accent px-4 py-2 font-semibold text-on-accent focus:translate-y-0"
      >
        Skip to content
      </button>

      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-surface p-4 lg:flex">
        <div className="px-2 pt-2 pb-7">
          <HomeLink />
        </div>
        <nav aria-label="Main" className="flex flex-1 flex-col gap-1">
          {primaryNav.map((item) => (
            <SidebarLink key={item.to} {...item} />
          ))}
          <div className="mt-auto">
            <SidebarLink to="/settings" label="Settings" icon={Settings} />
          </div>
        </nav>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="flex items-center justify-between border-b border-line bg-surface px-4 py-2 lg:hidden">
          <HomeLink />
          <Link
            to="/settings"
            aria-label="Settings"
            className="grid size-11 place-items-center rounded-lg text-muted hover:text-ink"
          >
            <Settings aria-hidden size={20} />
          </Link>
        </header>
        <main
          ref={main}
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-28 outline-none sm:px-8 lg:py-10"
        >
          <Suspense fallback={<div className="min-h-dvh" />}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {primaryNav.map((item) => (
          <TabLink key={item.to} {...item} />
        ))}
      </nav>
      <ScrollRestoration />
    </div>
  )
}
