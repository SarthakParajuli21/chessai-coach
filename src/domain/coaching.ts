import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'
import type { CoachLevel } from './coachLevel'
import type { EngineLine } from './evaluation'
import { findMotif, motifInfo, type Motif, type MotifFinding, type Target } from './motifs'
import { colorName, materialBalance, opposite, pieceNames, pieceValues } from './position'

export type Theme =
  | 'allowed-mate'
  | 'missed-mate'
  | 'hanging-piece'
  | 'fork'
  | 'pin'
  | 'skewer'
  | 'discovered-attack'
  | 'lost-material'
  | 'missed-material'
  | 'king-safety'
  | 'opening'
  | 'endgame'
  | 'positional'

export interface Explanation {
  /** Null for good moves. */
  theme: Theme | null
  /** The tactic involved, whether it was missed or allowed. */
  motif: Motif | null
  /**
   * `engine` when the engine's line proves it by winning something, `rule` when it is a general
   * principle that fits the position. Null when there is nothing to prove.
   */
  basis: 'engine' | 'rule' | null
  text: string
  /** What to do differently next time. */
  tip: string | null
}

export interface MoveContext {
  fenBefore: string
  /** The move played, in UCI notation. */
  uci: string
  moveNumber: number
  /** Engine lines before the move, best first. */
  before: EngineLine[]
  /** The engine's line after the move: how the opponent should answer. Null if the game ended. */
  after: EngineLine | null
}

type ByLevel = Record<CoachLevel, string>

export const themeInfo: Record<Theme, { title: string; advice: ByLevel }> = {
  'allowed-mate': {
    title: 'Walking into checkmate',
    advice: {
      beginner:
        'Before you move, ask: can my opponent give check next? Would my king have anywhere to go?',
      intermediate:
        'Before each move, look at every check your opponent could give next, and where your king would go.',
      advanced:
        'Check forcing lines against your own king first, including quiet moves that take away its last squares.',
    },
  },
  'missed-mate': {
    title: 'Missing checkmates',
    advice: {
      beginner:
        'Whenever you can give check, look at where the king can go. If nowhere, it’s mate.',
      intermediate:
        'When the enemy king is exposed, work through every check first, even ones that give up a piece.',
      advanced:
        'With an exposed king, calculate checks and captures to the end before you settle for winning material.',
    },
  },
  'hanging-piece': {
    title: 'Leaving pieces to be taken',
    advice: {
      beginner:
        'Before you let go of a piece, check that nothing can take it, and that you didn’t stop protecting another.',
      intermediate:
        'Before you let go of a piece, count who attacks and who defends the square it lands on, and the one it left.',
      advanced:
        'Recount defenders after every exchange. Loose pieces are what make most tactics work.',
    },
  },
  fork: {
    title: 'Falling for forks',
    advice: {
      beginner:
        'Watch the enemy knights. Before you move, see which of your pieces they could hit together.',
      intermediate:
        'Watch for squares where one enemy piece could attack two of yours, especially knight checks.',
      advanced:
        'Keep your king and heavy pieces off squares that share a knight’s jump, and cover the entry squares.',
    },
  },
  pin: {
    title: 'Getting pinned',
    advice: {
      beginner:
        'Don’t leave a piece standing in a straight line between an enemy piece and your king or queen.',
      intermediate:
        'When your king or queen shares a line with another of your pieces, expect a pin and break the line early.',
      advanced: 'Treat a pinned defender as no defender, and count what it was guarding.',
    },
  },
  skewer: {
    title: 'Getting skewered',
    advice: {
      beginner:
        'Avoid lining up your king or queen with another piece behind it on the same open line.',
      intermediate:
        'Before you put your king or queen on an open line, check what stands behind it.',
      advanced:
        'In open positions, look at every line your king and queen share with loose pieces.',
    },
  },
  'discovered-attack': {
    title: 'Missing discovered attacks',
    advice: {
      beginner:
        'Look behind the enemy piece in front. If it moves, what will the one behind it attack?',
      intermediate:
        'When an enemy rook, bishop or queen aims at your pieces through one of its own, treat it as a threat.',
      advanced: 'Resolve batteries early. A discovered check gives the front piece a free move.',
    },
  },
  'lost-material': {
    title: 'Losing material to tactics',
    advice: {
      beginner: 'After your opponent moves, ask what they want to take next.',
      intermediate:
        'Ask what your opponent’s last move threatens, then follow each capture through to the end.',
      advanced:
        'Extend your calculation one move past the last capture, and look for in-between moves.',
    },
  },
  'missed-material': {
    title: 'Missing chances to win material',
    advice: {
      beginner: 'On every move, first look for anything you can take for free.',
      intermediate: 'On every move, scan for checks, captures and threats before anything else.',
      advanced:
        'When an enemy piece is loose or short of defenders, search for a forcing way to exploit it.',
    },
  },
  'king-safety': {
    title: 'Weakening your king',
    advice: {
      beginner: 'Castle early, and leave the pawns in front of your king where they are.',
      intermediate:
        'Castle early, and leave the pawns in front of your king alone unless you have to move them.',
      advanced:
        'Before you move a shelter pawn, name the squares it gives up and who can use them.',
    },
  },
  opening: {
    title: 'Losing time in the opening',
    advice: {
      beginner:
        'In the first ten moves: knights and bishops out, a pawn in the center, and castle.',
      intermediate:
        'Bring out each minor piece once, claim the center and castle before you start an attack.',
      advanced:
        'Compare your move with the main line, and work out which central break it helps or gives up.',
    },
  },
  endgame: {
    title: 'Slipping in endgames',
    advice: {
      beginner: 'When the queens are gone, your king is safe to use. Walk it to the center.',
      intermediate:
        'With few pieces left, bring your king towards the center and push passed pawns.',
      advanced:
        'Settle the plan first: king activity, passed pawns, then which exchanges help you.',
    },
  },
  positional: {
    title: 'Losing ground in quiet positions',
    advice: {
      beginner:
        'When nothing is being attacked, find your least useful piece and give it a better square.',
      intermediate: 'When nothing is under attack, find your worst-placed piece and improve it.',
      advanced: 'Compare candidate moves by what they prevent, not only by what they do.',
    },
  },
}

const playUci = (chess: Chess, uci: string): Move | null => {
  try {
    return chess.move(uci)
  } catch {
    return null
  }
}

/** Turns an engine line into readable moves. */
export function lineToSan(fen: string, pv: string[], limit = Infinity): string[] {
  const chess = new Chess(fen)
  const sans: string[] = []
  for (const uci of pv.slice(0, limit)) {
    const move = playUci(chess, uci)
    if (!move) break
    sans.push(move.san)
  }
  return sans
}

/**
 * Material `color` gains over an engine line, in pawns. Stops once the exchanges are finished,
 * so a capture that is about to be answered isn't counted as a win.
 */
export function materialGain(fen: string, pv: string[], color: Color): number {
  const chess = new Chess(fen)
  const start = materialBalance(chess)
  let settled = 0
  for (const [index, uci] of pv.slice(0, 10).entries()) {
    const move = playUci(chess, uci)
    if (!move) break
    const reply = legalMove(chess, pv[index + 1])
    // A check in the middle of a line often comes before a capture, so wait for the answer to it.
    // When the line stops at the check there is no answer to wait for.
    const settledHere = reply ? !isCapture(reply) && !chess.isCheck() : true
    if (settledHere) {
      settled = materialBalance(chess) - start
      if (index >= 3) break
    }
  }
  return color === 'w' ? settled : -settled
}

const legalMove = (chess: Chess, uci: string | undefined) =>
  uci ? chess.moves({ verbose: true }).find((move) => move.lan === uci) : undefined

const isCapture = (move: Move) => move.isCapture() || move.isEnPassant()

const materialPhrase = (gain: number) => {
  if (gain >= 8) return 'a queen’s worth of material'
  if (gain >= 5) return 'about a rook’s worth of material'
  if (gain >= 3) return 'about a piece’s worth of material'
  return gain === 1 ? 'a pawn' : `about ${String(gain)} pawns’ worth of material`
}

const nonPawnMaterial = (chess: Chess) =>
  chess
    .board()
    .flat()
    .reduce((sum, piece) => sum + (piece && piece.type !== 'p' ? pieceValues[piece.type] : 0), 0)

export type Phase = 'opening' | 'middlegame' | 'endgame'

export function phaseOf(fen: string, moveNumber: number): Phase {
  if (nonPawnMaterial(new Chess(fen)) <= 26) return 'endgame'
  return moveNumber <= 10 ? 'opening' : 'middlegame'
}

const listOf = (items: string[]) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1) ?? ''}`

const nameTarget = ({ piece, square }: Target) =>
  piece === 'k' ? 'king' : `${pieceNames[piece]} on ${square}`

/** A move in words, for people still learning the notation. */
function spoken(move: Move): string {
  if (move.isKingsideCastle()) return 'castling short'
  if (move.isQueensideCastle()) return 'castling long'
  const action = move.captured
    ? `${pieceNames[move.piece]} takes ${pieceNames[move.captured]} on ${move.to}`
    : `${pieceNames[move.piece]} to ${move.to}`
  return move.promotion ? `${action}, becoming a ${pieceNames[move.promotion]}` : action
}

/** Notation, with the move spelled out for beginners. */
const write = (move: Move, level: CoachLevel) =>
  level === 'beginner' ? `${move.san} (${spoken(move)})` : move.san

const lineText = (fen: string, pv: string[], limit = 6) => lineToSan(fen, pv, limit).join(' ')

/** What a tactic does, from the side of the player it is used by or against. */
function describeMotif(
  { motif, attacker, targets }: MotifFinding,
  owner: 'your' | 'the enemy',
  level: CoachLevel,
): string {
  const piece = pieceNames[attacker.piece]
  const [front, back] = targets
  switch (motif) {
    case 'fork':
      return level === 'beginner'
        ? `That’s a fork: one ${piece} attacks ${owner} ${listOf(targets.map(nameTarget))} at the same time, and only one can be saved.`
        : `It’s a fork: one ${piece} attacks ${owner} ${listOf(targets.map(nameTarget))} at once.`
    case 'pin':
      if (!front || !back) return ''
      return level === 'beginner'
        ? `That’s a pin: ${owner} ${nameTarget(front)} can’t safely move, because the ${nameTarget(back)} is right behind it.`
        : `It pins ${owner} ${nameTarget(front)} to the ${nameTarget(back)}.`
    case 'skewer':
      if (!front || !back) return ''
      return level === 'beginner'
        ? `That’s a skewer: ${owner} ${nameTarget(front)} has to move, and the ${nameTarget(back)} behind it is lost.`
        : `It skewers ${owner} ${nameTarget(front)} and the ${nameTarget(back)} behind it.`
    case 'discovered-attack':
      if (!front) return ''
      return level === 'beginner'
        ? `That’s a discovered attack: moving out of the way lets the ${nameTarget(attacker)} attack ${owner} ${nameTarget(front)}.`
        : `It opens an attack from the ${nameTarget(attacker)} on ${owner} ${nameTarget(front)}.`
    case 'double-check':
      return front
        ? `It’s a double check, from the ${nameTarget(attacker)} and the ${nameTarget(front)}, so the king has to move.`
        : ''
    case 'hanging-piece':
      return front ? `Nothing defends ${owner} ${nameTarget(front)}.` : ''
    case 'back-rank-mate':
    case 'smothered-mate':
      return level === 'beginner'
        ? `The pattern is called a ${motif === 'back-rank-mate' ? 'back-rank mate' : 'smothered mate'}: ${motifInfo[motif].meaning}.`
        : `The pattern is a ${motif === 'back-rank-mate' ? 'back-rank mate' : 'smothered mate'}.`
    case 'mate':
    case 'defense':
      return ''
  }
}

const tacticThemes = new Set<Motif>(['fork', 'pin', 'skewer', 'discovered-attack'])

const ruleThemes = new Set<Theme>(['king-safety', 'opening', 'endgame', 'positional'])

/** Explains a move that cost something. Every claim is read off the board or the engine's line. */
export function explainMistake(
  context: MoveContext,
  level: CoachLevel = 'intermediate',
): Explanation {
  const { fenBefore, uci, moveNumber, before, after } = context
  const position = new Chess(fenBefore)
  const mover = position.turn()
  const enemy = opposite(mover)
  const best = before[0]
  const chess = new Chess(fenBefore)
  const played = playUci(chess, uci)
  if (!played) throw new Error(`Illegal move ${uci} in ${fenBefore}`)
  const fenAfter = chess.fen()
  const bestMove = best ? playUci(new Chess(fenBefore), best.pv[0] ?? '') : null
  const reply = after ? playUci(new Chess(fenAfter), after.pv[0] ?? '') : null

  const explain = (
    theme: Theme,
    parts: (string | false | undefined)[],
    motif: Motif | null = null,
    line?: string,
  ): Explanation => ({
    theme,
    motif,
    basis: ruleThemes.has(theme) ? 'rule' : 'engine',
    text: [...parts, level === 'advanced' && line ? `Line: ${line}.` : '']
      .filter(Boolean)
      .join(' '),
    tip: themeInfo[theme].advice[level],
  })
  const punishment = after ? lineText(fenAfter, after.pv) : ''
  const missed = best ? lineText(fenBefore, best.pv) : ''

  if (after?.score.kind === 'mate' && after.score.winner === enemy) {
    const alreadyLost = best?.score.kind === 'mate' && best.score.winner === enemy
    if (!alreadyLost && reply) {
      const finding = findMotif(fenAfter, after.pv)
      return explain(
        'allowed-mate',
        [
          after.score.moves === 1
            ? `This allows ${write(reply, level)}, which is checkmate.`
            : `This lets ${colorName(enemy)} force checkmate in ${String(after.score.moves)}, starting with ${write(reply, level)}.`,
          finding && describeMotif(finding, 'your', level),
        ].map((part) => part ?? ''),
        finding?.motif ?? 'mate',
        after.score.moves > 1 ? punishment : undefined,
      )
    }
  }

  const stillMating = after?.score.kind === 'mate' && after.score.winner === mover
  if (best?.score.kind === 'mate' && best.score.winner === mover && !stillMating && bestMove) {
    const finding = findMotif(fenBefore, best.pv)
    return explain(
      'missed-mate',
      [
        best.score.moves === 1
          ? `You had checkmate with ${write(bestMove, level)}.`
          : `You had a forced checkmate in ${String(best.score.moves)}, starting with ${write(bestMove, level)}.`,
        finding ? describeMotif(finding, 'the enemy', level) : '',
      ],
      finding?.motif ?? 'mate',
      best.score.moves > 1 ? missed : undefined,
    )
  }

  // Compare against what best play kept, so losses that were coming anyway aren't blamed on this move.
  const bestGain = best ? materialGain(fenBefore, best.pv, mover) : 0
  const playedGain = materialGain(fenBefore, [uci, ...(after?.pv ?? [])], mover)
  const enemyGain = after ? materialGain(fenAfter, after.pv, enemy) : 0

  if (after && reply && enemyGain >= 2 && bestGain - playedGain >= 2) {
    const finding = findMotif(fenAfter, after.pv)
    if (finding && tacticThemes.has(finding.motif)) {
      return explain(
        finding.motif as Theme,
        [
          `This allows ${write(reply, level)}.`,
          describeMotif(finding, 'your', level),
          level !== 'beginner' && `It wins ${materialPhrase(enemyGain)}.`,
        ],
        finding.motif,
        punishment,
      )
    }
    // A loose pawn that opens the way to something bigger isn't really about the pawn.
    if (reply.captured && enemyGain <= pieceValues[reply.captured] + 1) {
      const name = pieceNames[reply.captured]
      const defended = new Chess(fenAfter).attackers(reply.to, mover).length > 0
      return explain(
        'hanging-piece',
        [
          reply.to === played.to
            ? `${played.san} puts your ${name} on a square where it can be taken.`
            : `This leaves your ${name} on ${reply.to} to be taken.`,
          defended
            ? `${write(reply, level)} wins ${materialPhrase(enemyGain)} once the exchanges are done.`
            : `Nothing defends it, so ${write(reply, level)} wins it.`,
        ],
        'hanging-piece',
        punishment,
      )
    }
    return explain(
      'lost-material',
      [
        `After ${write(reply, level)}, ${colorName(enemy)} wins ${materialPhrase(enemyGain)}.`,
        level === 'beginner' && after.pv.length > 2 && `Play continues ${punishment}.`,
      ],
      null,
      punishment,
    )
  }

  if (best && bestMove && bestGain >= 2 && bestGain - playedGain >= 2) {
    const finding = findMotif(fenBefore, best.pv)
    return explain(
      'missed-material',
      [
        'You had a chance to win material.',
        bestMove.captured
          ? `${write(bestMove, level)} would have taken the ${pieceNames[bestMove.captured]} on ${bestMove.to}, winning ${materialPhrase(bestGain)}.`
          : `${write(bestMove, level)} would have won ${materialPhrase(bestGain)}.`,
        finding ? describeMotif(finding, 'the enemy', level) : '',
      ],
      finding?.motif ?? null,
      missed,
    )
  }

  // Nothing tactical, so describe what the better move does instead.
  const better =
    best && bestMove
      ? [
          `${write(bestMove, level)} was better.`,
          ...ideasBehind(fenBefore, best.pv, level).slice(0, level === 'beginner' ? 1 : 2),
        ]
      : []
  const costsPawn = best !== undefined && bestGain - playedGain >= 1
  const cost = costsPawn && 'Compared with the best move, this costs about a pawn.'
  const rights = position.getCastlingRights(mover)
  if (
    played.piece === 'k' &&
    !played.isKingsideCastle() &&
    !played.isQueensideCastle() &&
    (rights.k || rights.q)
  ) {
    return explain(
      'king-safety',
      ['Moving the king gives up the right to castle.', ...better],
      null,
      missed,
    )
  }
  if (played.piece === 'p' && nonPawnMaterial(position) > 20 && shieldsKing(position, played)) {
    return explain(
      'king-safety',
      ['That pawn was sheltering your king, and pawns can’t move back.', ...better],
      null,
      missed,
    )
  }
  const phase = phaseOf(fenBefore, moveNumber)
  if (phase === 'opening') {
    const homeRank = mover === 'w' ? '1' : '8'
    const minorHomes = ['b', 'c', 'f', 'g'].map((file) => `${file}${homeRank}` as Square)
    const undeveloped = minorHomes.some((square) => {
      const piece = chess.get(square)
      return piece?.color === mover && /[nb]/.test(piece.type)
    })
    const again =
      /[nb]/.test(played.piece) && played.from.charAt(1) !== homeRank && !played.captured
    return explain(
      'opening',
      [
        played.piece === 'q' && undeveloped
          ? `The queen has moved on move ${String(moveNumber)}, while other pieces are still undeveloped.`
          : again && undeveloped
            ? `This moves the same ${pieceNames[played.piece]} again while other pieces wait.`
            : cost || 'This doesn’t make the most of the opening.',
        ...better,
      ],
      null,
      missed,
    )
  }
  if (phase === 'endgame') {
    return explain(
      'endgame',
      [cost || 'With few pieces left, small differences decide games.', ...better],
      null,
      missed,
    )
  }
  // No capture, mate or tactic explains it, so say that instead of guessing at a reason.
  return explain(
    'positional',
    [
      cost || 'This weakens your position, but there’s no single capture or threat behind it.',
      ...better,
      level !== 'advanced' && 'Compare the two lines to see how they differ.',
    ],
    null,
    missed,
  )
}

/** True when a pawn starts directly in front of its own castled king. */
function shieldsKing(chess: Chess, move: Move) {
  const king = chess.findPiece({ type: 'k', color: move.color })[0]
  if (!king || !/[abcgh]/.test(king.charAt(0))) return false
  const homeRank = move.color === 'w' ? '1' : '8'
  const pawnRank = move.color === 'w' ? '2' : '7'
  const distance = Math.abs(king.charCodeAt(0) - move.from.charCodeAt(0))
  return king.charAt(1) === homeRank && move.from.charAt(1) === pawnRank && distance <= 1
}

const minorOrMajor = (piece: PieceSymbol) => piece !== 'p' && piece !== 'k'

/** What the first move of a line does, most important first. Only things visible on the board. */
function ideasBehind(fen: string, pv: string[], level: CoachLevel): string[] {
  const before = new Chess(fen)
  const mover = before.turn()
  const enemy = opposite(mover)
  const after = new Chess(fen)
  const move = playUci(after, pv[0] ?? '')
  if (!move) return []
  const ideas: string[] = []

  const gain = materialGain(fen, pv, mover)
  const finding = gain >= 2 ? findMotif(fen, pv) : null
  if (move.promotion) ideas.push(`The pawn becomes a ${pieceNames[move.promotion]}.`)
  else if (gain >= 1 && (move.captured || finding)) {
    ideas.push(`It wins ${materialPhrase(gain)}.`)
  } else if (move.captured) ideas.push(`It takes the ${pieceNames[move.captured]} on ${move.to}.`)
  if (finding) {
    const text = describeMotif(finding, 'the enemy', level)
    if (text) ideas.push(text)
  }
  if (move.isKingsideCastle() || move.isQueensideCastle()) {
    ideas.push('Castling tucks the king away and brings a rook into play.')
  } else if (after.isCheck()) ideas.push('It gives check.')

  const inDanger = (chess: Chess, square: Square) =>
    chess.attackers(square, enemy).length > 0 && chess.attackers(square, mover).length === 0
  if (minorOrMajor(move.piece) && !move.captured && inDanger(before, move.from)) {
    ideas.push(`It moves your ${pieceNames[move.piece]} out of danger.`)
  }
  const saved = before
    .board()
    .flat()
    .find(
      (piece) =>
        piece?.color === mover &&
        minorOrMajor(piece.type) &&
        piece.square !== move.from &&
        inDanger(before, piece.square) &&
        after.attackers(piece.square, mover).includes(move.to),
    )
  if (saved) ideas.push(`It protects your ${pieceNames[saved.type]} on ${saved.square}.`)

  if (!finding && !after.isCheck()) {
    const hit = after
      .board()
      .flat()
      .find(
        (piece) =>
          piece?.color === enemy &&
          minorOrMajor(piece.type) &&
          after.attackers(piece.square, mover).includes(move.to) &&
          (after.attackers(piece.square, enemy).length === 0 ||
            pieceValues[piece.type] > pieceValues[move.piece]),
      )
    if (hit) ideas.push(`It attacks the ${pieceNames[hit.type]} on ${hit.square}.`)
  }

  const homeRank = mover === 'w' ? '1' : '8'
  if ((move.piece === 'n' || move.piece === 'b') && move.from.charAt(1) === homeRank) {
    ideas.push(`It brings a ${pieceNames[move.piece]} into play.`)
  }
  if (move.piece === 'p' && /^[de][45]$/.test(move.to)) {
    ideas.push('It claims space in the center.')
  }
  if (move.piece === 'r') {
    const file = move.to.charAt(0)
    const open = [2, 3, 4, 5, 6, 7].every(
      (rank) => after.get(`${file}${String(rank)}` as Square)?.type !== 'p',
    )
    if (open && file !== move.from.charAt(0)) ideas.push('It puts the rook on an open file.')
  }
  return ideas
}

/** Says why the engine recommends a move, for the analysis board. */
export function explainRecommendation(fen: string, lines: EngineLine[], level: CoachLevel): string {
  const best = lines[0]
  const chess = new Chess(fen)
  const mover = chess.turn()
  const move = best && playUci(chess, best.pv[0] ?? '')
  if (!best || !move) return ''
  const name = write(move, level)

  if (best.score.kind === 'mate') {
    const count = String(best.score.moves)
    if (best.score.winner !== mover) return `${name} holds out longest, but it can’t stop the mate.`
    const finding = findMotif(fen, best.pv)
    const pattern = finding ? describeMotif(finding, 'the enemy', level) : ''
    return [
      best.score.moves === 1 ? `${name} is checkmate.` : `${name} forces checkmate in ${count}.`,
      pattern,
    ]
      .filter(Boolean)
      .join(' ')
  }
  const ideas = ideasBehind(fen, best.pv, level).slice(0, 3)
  const plan = lineText(fen, best.pv)
  if (ideas.length === 0) {
    return `${name} improves the position without a direct threat. The engine expects ${plan}.`
  }
  return [
    `${name} is the engine’s choice.`,
    ...ideas,
    level === 'advanced' && `It expects ${plan}.`,
  ]
    .filter(Boolean)
    .join(' ')
}

/** Says what a sound move achieves, without claiming more than the board shows. */
export function explainGoodMove(
  context: MoveContext,
  isBest: boolean,
  isOnlyMove: boolean,
  level: CoachLevel = 'intermediate',
): Explanation {
  const { fenBefore, uci, after } = context
  const chess = new Chess(fenBefore)
  const mover = chess.turn()
  const move = playUci(chess, uci)
  if (!move) throw new Error(`Illegal move ${uci} in ${fenBefore}`)
  const good = (text: string, motif: Motif | null = null): Explanation => ({
    theme: null,
    motif,
    basis: null,
    text,
    tip: null,
  })
  if (chess.isCheckmate()) {
    const finding = findMotif(fenBefore, [uci])
    const pattern = finding ? describeMotif(finding, 'the enemy', level) : ''
    return good(`Checkmate. Well finished.${pattern ? ` ${pattern}` : ''}`, finding?.motif ?? null)
  }

  const facts = ideasBehind(fenBefore, [uci, ...(after?.pv ?? [])], level)
  if (after?.score.kind === 'mate' && after.score.winner === mover) {
    facts.unshift(`It forces checkmate in ${String(after.score.moves)}.`)
  }
  const opening = isOnlyMove
    ? 'This was the only move that kept your position together.'
    : isBest
      ? 'This is the engine’s first choice.'
      : 'A sound move that keeps your position healthy.'
  return good([opening, ...facts.slice(0, 3)].join(' '))
}
