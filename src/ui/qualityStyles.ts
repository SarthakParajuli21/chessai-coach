import type { Quality } from '@/domain/review'

/** Name, chess notation mark and colour for each kind of move. Colour never stands alone. */
export const qualityStyles: Record<Quality, { label: string; mark: string; text: string }> = {
  best: { label: 'Best move', mark: '', text: 'text-accent' },
  excellent: { label: 'Excellent', mark: '', text: 'text-accent' },
  good: { label: 'Good', mark: '', text: 'text-accent' },
  forced: { label: 'Only move', mark: '', text: 'text-muted' },
  inaccuracy: { label: 'Inaccuracy', mark: '?!', text: 'text-inaccuracy' },
  mistake: { label: 'Mistake', mark: '?', text: 'text-clock' },
  blunder: { label: 'Blunder', mark: '??', text: 'text-blunder' },
}
