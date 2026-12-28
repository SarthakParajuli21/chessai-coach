import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'
import { opposite, pieceValues } from './position'

export const motifs = [
  'hanging-piece',
  'fork',
  'pin',
  'skewer',
  'discovered-attack',
  'double-check',
  'back-rank-mate',
  'smothered-mate',
  'mate',
  'defense',
] as const
export type Motif = (typeof motifs)[number]

export const isMotif = (value: string): value is Motif =>
  (motifs as readonly string[]).includes(value)

export const motifInfo: Record<Motif, { name: string; meaning: string }> = {
  'hanging-piece': { name: 'Loose pieces', meaning: 'taking a piece that isn’t protected' },
  fork: {
    name: 'Forks',
    meaning: 'one piece attacking two targets at once, also called a double attack',
  },
  pin: { name: 'Pins', meaning: 'a piece that can’t move without exposing a better one behind it' },
  skewer: {
    name: 'Skewers',
    meaning: 'attacking a valuable piece so that it must move and expose the one behind it',
  },
  'discovered-attack': {
    name: 'Discovered attacks',
    meaning: 'moving one piece to open an attack from another behind it',
  },
  'double-check': {
    name: 'Double checks',
    meaning: 'two pieces giving check at once, so that only a king move can answer',
  },
  'back-rank-mate': {
    name: 'Back-rank mates',
    meaning: 'checkmate along the first or last rank, with the king shut in by its own pieces',
  },
  'smothered-mate': {
    name: 'Smothered mates',
    meaning: 'a knight checkmating a king that is boxed in by its own pieces',
  },
  mate: { name: 'Checkmates', meaning: 'finding the finish against an exposed king' },
  defense: {
    name: 'Defense',
    meaning: 'finding the move that holds when everything else loses',
  },
}

export interface Target {
  piece: PieceSymbol
  square: Square
}

export interface MotifFinding {
  motif: Motif
  /** The piece doing the work. */
  attacker: Target
  /** What it hits: the front piece first for pins and skewers. */
  targets: Target[]
}

const straight = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const
const diagonal = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const

const directionsOf = (piece: PieceSymbol) => {
  if (piece === 'r') return straight
  if (piece === 'b') return diagonal
  return piece === 'q' ? [...straight, ...diagonal] : []
}

/** Squares from one square outwards, up to the edge of the board. */
function ray(from: Square, [file, rank]: readonly [number, number]): Square[] {
  const squares: Square[] = []
  let x = from.charCodeAt(0) - 97 + file
  let y = Number(from.charAt(1)) + rank
  while (x >= 0 && x < 8 && y >= 1 && y <= 8) {
    squares.push(`${String.fromCharCode(97 + x)}${String(y)}` as Square)
    x += file
    y += rank
  }
  return squares
}

const piecesOf = (chess: Chess, color: Color) =>
  chess
    .board()
    .flat()
    .flatMap((piece) =>
      piece?.color === color ? [{ piece: piece.type, square: piece.square }] : [],
    )

/** The king can't be taken, but attacking it always counts. */
const worth = (piece: PieceSymbol) => (piece === 'k' ? 100 : pieceValues[piece])

const isLoose = (chess: Chess, square: Square, owner: Color) =>
  chess.attackers(square, owner).length === 0

/** Enemy pieces that the piece on `square` attacks and that are worth attacking. */
export function forkTargets(chess: Chess, square: Square): Target[] {
  const attacker = chess.get(square)
  if (!attacker) return []
  const enemy = opposite(attacker.color)
  return piecesOf(chess, enemy).filter(({ square: target, piece }) => {
    if (!chess.attackers(target, attacker.color).includes(square)) return false
    return worth(piece) > worth(attacker.type) || (piece !== 'p' && isLoose(chess, target, enemy))
  })
}

/** The first two pieces the long-range piece on `square` looks at in each direction. */
function lineUps(chess: Chess, square: Square): [Target, Target][] {
  const attacker = chess.get(square)
  if (!attacker) return []
  return directionsOf(attacker.type).flatMap((direction) => {
    const seen = ray(square, direction).flatMap((at) => {
      const piece = chess.get(at)
      return piece ? [{ piece: piece.type, square: at, color: piece.color }] : []
    })
    const [front, back] = seen
    const enemy = opposite(attacker.color)
    if (front?.color !== enemy || back?.color !== enemy) return []
    return [
      [
        { piece: front.piece, square: front.square },
        { piece: back.piece, square: back.square },
      ] as [Target, Target],
    ]
  })
}

function pinnedBy(chess: Chess, square: Square): [Target, Target] | null {
  return (
    lineUps(chess, square).find(
      ([front, back]) =>
        front.piece !== 'p' && front.piece !== 'k' && worth(back.piece) > worth(front.piece),
    ) ?? null
  )
}

function skeweredBy(chess: Chess, square: Square): [Target, Target] | null {
  const attacker = chess.get(square)
  if (!attacker) return null
  return (
    lineUps(chess, square).find(
      ([front, back]) =>
        worth(front.piece) > worth(attacker.type) &&
        worth(front.piece) > worth(back.piece) &&
        back.piece !== 'p',
    ) ?? null
  )
}

/** An attack that a move opened by getting out of the way. */
function discoveredBy(after: Chess, move: Move): MotifFinding | null {
  const enemy = opposite(move.color)
  for (const attacker of piecesOf(after, move.color)) {
    if (attacker.square === move.to) continue
    for (const direction of directionsOf(attacker.piece)) {
      const path = ray(attacker.square, direction)
      const hit = path.findIndex((square) => after.get(square))
      const square = path[hit]
      const target = square && after.get(square)
      if (target?.color !== enemy || target.type === 'p' || !square) continue
      const opened = path.slice(0, hit).includes(move.from)
      const matters = worth(target.type) > worth(attacker.piece) || isLoose(after, square, enemy)
      if (opened && matters) {
        return {
          motif: 'discovered-attack',
          attacker,
          targets: [{ piece: target.type, square }],
        }
      }
    }
  }
  return null
}

/** Names the pattern of a finished checkmate. */
function matePattern(chess: Chess, move: Move): Motif {
  const loser = opposite(move.color)
  const king = chess.findPiece({ type: 'k', color: loser })[0]
  if (!king) return 'mate'
  const around = [...straight, ...diagonal].flatMap((direction) => ray(king, direction).slice(0, 1))
  const boxedIn = (squares: Square[]) =>
    squares.every((square) => chess.get(square)?.color === loser)

  if (move.piece === 'n' && !move.promotion && boxedIn(around)) return 'smothered-mate'
  const homeRank = loser === 'w' ? '1' : '8'
  const inFront = around.filter((square) => square.charAt(1) !== homeRank)
  const heavy = chess.get(move.to)?.type
  if (
    king.charAt(1) === homeRank &&
    move.to.charAt(1) === homeRank &&
    (heavy === 'r' || heavy === 'q') &&
    inFront.filter((square) => chess.get(square)?.color === loser).length >= 2
  ) {
    return 'back-rank-mate'
  }
  return 'mate'
}

/**
 * Names the tactic behind a line that is known to win material or give mate. The line has to prove
 * it: a fork, pin or skewer only counts if one of its targets is captured later in the line.
 */
export function findMotif(fen: string, pv: string[]): MotifFinding | null {
  const chess = new Chess(fen)
  const played: Move[] = []
  let atFirst: Chess | null = null
  for (const uci of pv.slice(0, 10)) {
    try {
      played.push(chess.move(uci))
    } catch {
      break
    }
    atFirst ??= new Chess(chess.fen())
  }
  const first = played[0]
  const last = played.at(-1)
  if (!first || !last || !atFirst) return null
  const { color } = first

  if (chess.isCheckmate() && last.color === color) {
    const piece = chess.get(last.to)?.type ?? last.piece
    return { motif: matePattern(chess, last), attacker: { piece, square: last.to }, targets: [] }
  }

  const position = atFirst
  const attacker: Target = { piece: position.get(first.to)?.type ?? first.piece, square: first.to }
  const captured = new Set(
    played
      .slice(1)
      .filter((move) => move.color === color && move.captured)
      .map((move) => move.to),
  )
  const proven = (targets: Target[]) => targets.some(({ square }) => captured.has(square))

  const enemyKing = position.findPiece({ type: 'k', color: opposite(color) })[0]
  if (enemyKing) {
    const checkers = position.attackers(enemyKing, color)
    if (checkers.length >= 2) {
      const other = checkers.find((square) => square !== first.to) ?? first.to
      return {
        motif: 'double-check',
        attacker,
        targets: [{ piece: position.get(other)?.type ?? 'r', square: other }],
      }
    }
  }

  // The forking piece has to collect its prize itself. If it is taken first, something else is at work.
  const collects = played
    .slice(1)
    .find((move) => move.color === color && move.from === first.to && move.captured)
  const forked = forkTargets(position, first.to)
  if (forked.length >= 2 && forked.some(({ square }) => square === collects?.to))
    return { motif: 'fork', attacker, targets: forked }
  const discovered = discoveredBy(position, first)
  if (discovered && (proven(discovered.targets) || discovered.targets[0]?.piece === 'k')) {
    return discovered
  }
  const skewered = skeweredBy(position, first.to)
  if (skewered && captured.has(skewered[1].square)) {
    return { motif: 'skewer', attacker, targets: skewered }
  }
  const pinned = pinnedBy(position, first.to)
  if (pinned && proven(pinned)) return { motif: 'pin', attacker, targets: pinned }

  if (first.captured && first.captured !== 'p') {
    const before = new Chess(fen)
    if (isLoose(before, first.to, opposite(color))) {
      return {
        motif: 'hanging-piece',
        attacker,
        targets: [{ piece: first.captured, square: first.to }],
      }
    }
  }
  return null
}
