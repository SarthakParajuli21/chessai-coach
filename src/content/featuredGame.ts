/** Morphy v. Duke of Brunswick and Count Isouard, Paris 1858, before 16.Qb8+. */
export const operaGame = {
  title: 'Morphy’s Opera Game, Paris 1858',
  fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16',
  prompt: 'White to move and mate in two.',
  moves: [
    { san: 'Qb8+', note: 'The queen gives herself up to drag the knight off d7.' },
    { san: 'Nxb8', note: 'Forced. Nothing else answers the check.' },
    { san: 'Rd8#', note: 'With the d-file open, the rook mates, guarded by the bishop on g5.' },
  ],
} as const
