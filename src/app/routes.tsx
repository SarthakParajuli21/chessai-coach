import { lazy } from 'react'
import type { RouteObject } from 'react-router'
import { SettingsPage } from '@/features/settings/SettingsPage'
import { AppShell } from './AppShell'
import { ErrorPage, NotFoundPage } from './ErrorPage'

// Loaded on demand, so no page waits for board, engine or chart code it doesn't use.
const DashboardPage = lazy(() =>
  import('@/features/dashboard/DashboardPage').then(({ DashboardPage }) => ({
    default: DashboardPage,
  })),
)
const PlayPage = lazy(() =>
  import('@/features/play/PlayPage').then(({ PlayPage }) => ({ default: PlayPage })),
)
const AnalysisPage = lazy(() =>
  import('@/features/analysis/AnalysisPage').then(({ AnalysisPage }) => ({
    default: AnalysisPage,
  })),
)
const GamesPage = lazy(() =>
  import('@/features/games/GamesPage').then(({ GamesPage }) => ({ default: GamesPage })),
)
const ReviewPage = lazy(() =>
  import('@/features/review/ReviewPage').then(({ ReviewPage }) => ({ default: ReviewPage })),
)
const TrainingPage = lazy(() =>
  import('@/features/training/TrainingPage').then(({ TrainingPage }) => ({
    default: TrainingPage,
  })),
)
const TacticsPage = lazy(() =>
  import('@/features/training/TacticsPage').then(({ TacticsPage }) => ({ default: TacticsPage })),
)
const OpeningPage = lazy(() =>
  import('@/features/training/OpeningPage').then(({ OpeningPage }) => ({ default: OpeningPage })),
)
const ExplorerPage = lazy(() =>
  import('@/features/training/ExplorerPage').then(({ ExplorerPage }) => ({
    default: ExplorerPage,
  })),
)
const OpeningsPage = lazy(() =>
  import('@/features/training/ListPages').then(({ OpeningsPage }) => ({ default: OpeningsPage })),
)
const EndgamesPage = lazy(() =>
  import('@/features/training/ListPages').then(({ EndgamesPage }) => ({ default: EndgamesPage })),
)
const EndgamePage = lazy(() =>
  import('@/features/training/EndgamePage').then(({ EndgamePage }) => ({ default: EndgamePage })),
)
const ProgressPage = lazy(() =>
  import('@/features/progress/ProgressPage').then(({ ProgressPage }) => ({
    default: ProgressPage,
  })),
)

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <AppShell />,
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'play', element: <PlayPage /> },
      { path: 'analysis', element: <AnalysisPage /> },
      { path: 'games', element: <GamesPage /> },
      { path: 'games/:gameId', element: <ReviewPage /> },
      { path: 'training', element: <TrainingPage /> },
      { path: 'training/tactics', element: <TacticsPage /> },
      { path: 'training/openings', element: <OpeningsPage /> },
      { path: 'training/openings/explorer', element: <ExplorerPage /> },
      { path: 'training/openings/:openingId', element: <OpeningPage /> },
      { path: 'training/endgames', element: <EndgamesPage /> },
      { path: 'training/endgames/:endgameId', element: <EndgamePage /> },
      { path: 'progress', element: <ProgressPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]
