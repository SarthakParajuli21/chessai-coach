export interface OpeningMistake {
  /** Opening in the practice repertoire. */
  openingId: string
  /** Moves up to the mistake. */
  moves: string
  mistake: string
  /** The answer, ending on a move by the side that punishes the mistake. */
  punish: string
  /** What goes wrong. */
  why: string
}

/**
 * Checked with Stockfish by tests/integration/openings.test.ts: each mistake gives away at least ten
 * points of winning chances, and each answer starts with a move the engine agrees with.
 */
export const openingMistakes: OpeningMistake[] = [
  {
    openingId: 'italian',
    moves: 'e4 e5 Nf3 Nc6 Bc4 Nd4',
    mistake: 'Nxe5',
    punish: 'Qg5',
    why: 'The pawn looks free, but the queen attacks the knight on e5 and the pawn on g2 together.',
  },
  {
    openingId: 'italian',
    moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5',
    mistake: 'Nxd5',
    punish: 'Nxf7 Kxf7 Qf3+',
    why: 'Taking back lets White give up a knight to drag the king out. The queen then hits the king and the knight on d5.',
  },
  {
    openingId: 'italian',
    moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5',
    mistake: 'h6',
    punish: 'Nxf7',
    why: 'Chasing the knight ignores its threat. On f7 it attacks the queen and the rook.',
  },
  {
    openingId: 'london',
    moves: 'd4 d5 Bf4 Nf6 e3',
    mistake: 'Nh5',
    punish: 'Qxh5',
    why: 'The knight goes for the bishop, but e3 has just opened the queen’s diagonal to h5.',
  },
  {
    openingId: 'london',
    moves: 'd4 d5 Bf4 c5 e3 Nc6 Nf3 Qb6',
    mistake: 'b3',
    punish: 'cxd4',
    why: 'Guarding the pawn is too slow. White stood better after Nc3, and now the game is level.',
  },
  {
    openingId: 'scotch',
    moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5',
    mistake: 'Bc4',
    punish: 'Bxd4',
    why: 'The knight on d4 is attacked twice and defended once. It needed help before anything else.',
  },
  {
    openingId: 'scotch',
    moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3',
    mistake: 'Nf6',
    punish: 'Nxc6 bxc6 Bxc5',
    why: 'Be3 set up a discovered attack. Once the knights are traded, the bishop on c5 has no defender.',
  },
  {
    openingId: 'ruy-lopez',
    moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 d6 d4 b5 Bb3 Nxd4 Nxd4 exd4',
    mistake: 'Qxd4',
    punish: 'c5 Qc3 c4',
    why: 'This is the Noah’s Ark trap. The pawns gain time on the queen and then shut in the bishop on b3.',
  },
  {
    openingId: 'ruy-lopez',
    moves: 'e4 e5 Nf3 Nc6 Bb5 Nf6 d3 Ne7',
    mistake: 'Nxe5',
    punish: 'c6',
    why: 'This is the Mortimer trap. The pawn hits the bishop, and Qa5+ next picks up the knight on e5.',
  },
  {
    openingId: 'queens-gambit',
    moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 cxd5 exd5',
    mistake: 'Nxd5',
    punish: 'Nxd5 Bxd8 Bb4+',
    why: 'This is the Elephant trap. The knight isn’t really pinned: Black gives up the queen, and the check wins it back with a piece on top.',
  },
  {
    openingId: 'caro-kann',
    moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Qe2',
    mistake: 'Ngf6',
    punish: 'Nd6#',
    why: 'The e-pawn is pinned to the king by the queen on e2, so nothing can take the knight on d6.',
  },
  {
    openingId: 'caro-kann',
    moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4',
    mistake: 'e6',
    punish: 'h5',
    why: 'The h-pawn was threatening to trap the bishop. It needed a way out with h6 or h5.',
  },
  {
    openingId: 'french',
    moves: 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 Bd3 cxd4 cxd4',
    mistake: 'Nxd4',
    punish: 'Nxd4 Qxd4 Bb5+',
    why: 'The pawn on d4 is bait. The bishop gives check, and the white queen takes the one on d4.',
  },
  {
    openingId: 'sicilian-najdorf',
    moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bc4 e6 Bb3 Be7 O-O',
    mistake: 'Nbd7',
    punish: 'Bxe6',
    why: 'The knight blocks the bishop that was guarding e6, and White can strike there.',
  },
  {
    openingId: 'sicilian-najdorf',
    moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bc4',
    mistake: 'Nxe4',
    punish: 'Qh5',
    why: 'Black hopes to win a pawn, but the queen attacks f7 with the bishop’s help before Black is ready.',
  },
  {
    openingId: 'scandinavian',
    moves: 'e4 d5 exd5 Qxd5 Nc3',
    mistake: 'Qc6',
    punish: 'Bb5',
    why: 'The bishop pins the queen to the king. It is protected by the knight on c3.',
  },
  {
    openingId: 'slav',
    moves: 'd4 d5 c4 c6 Nf3 Bf5 cxd5 cxd5 Qb3',
    mistake: 'b6',
    punish: 'e4',
    why: 'The pawn move weakens the light squares. Opening the center lets the bishop reach b5 with check.',
  },
  {
    openingId: 'kings-indian',
    moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O exd4 Nxd4',
    mistake: 'Nxe4',
    punish: 'Nxe4 d5 Nc3',
    why: 'Black hopes that d5 wins the piece back. The knight simply steps away and White stays ahead.',
  },
]
