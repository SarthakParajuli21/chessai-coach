import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import { fenAt, gameFromSans, goTo, playMove, type Game, type MoveInput } from '@/domain/game'
import { turnOf } from '@/domain/position'
import { isRightMove } from '@/domain/puzzles'

const REPLY_DELAY = 450

export interface TrainerResult {
  solved: boolean
  hinted: boolean
  mistaken: boolean
}

interface Options {
  startFen: string
  /** The whole line in UCI notation. */
  moves: string[]
  side: 'w' | 'b'
  /** Any checkmate is a right answer, even if the line has another. */
  acceptMates?: boolean
  onMistake?: (played: Game) => void
  onFinish: (result: TrainerResult) => void
}

/** Runs the user through a line of moves, answering for the other side. Remount it for a new line. */
export function useLineTrainer({
  startFen,
  moves,
  side,
  acceptMates = false,
  onMistake,
  onFinish,
}: Options) {
  const line = useMemo(() => gameFromSans(startFen, moves), [startFen, moves])
  const [step, setStep] = useState(0)
  const [hint, setHint] = useState(0)
  const [hinted, setHinted] = useState(false)
  const [mistaken, setMistaken] = useState(false)
  const [wrong, setWrong] = useState<string | null>(null)
  const [finish, setFinish] = useState<'solved' | 'shown' | null>(null)
  /** Set when the user mated in their own way, or is looking back after finishing. */
  const [shown, setShown] = useState<Game | null>(null)

  const game = shown ?? goTo(line, step)
  const usersTurn = !finish && turnOf(fenAt(game)) === side
  const waiting = !finish && !usersTurn && step < moves.length

  // An effect event, so a new callback on every render can't restart the timer below.
  const finishLine = useEffectEvent(() => {
    setFinish('solved')
    onFinish({ solved: true, hinted, mistaken })
  })
  useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(() => {
      setStep((current) => current + 1)
      // A line can end on the other side's move, and then there is nothing left to find.
      if (step + 1 === moves.length) finishLine()
    }, REPLY_DELAY)
    return () => {
      clearTimeout(timer)
    }
  }, [waiting, step, moves.length])

  const play = (input: MoveInput | string): boolean => {
    const expected = moves[step]
    const next = usersTurn && expected ? playMove(game, input) : null
    const played = next?.moves.at(-1)
    if (!next || !played || !expected) return false
    const right = acceptMates
      ? isRightMove(fenAt(game), expected, played.uci)
      : played.uci === expected
    if (!right) {
      setWrong(played.san)
      setMistaken(true)
      onMistake?.(next)
      return true
    }
    setWrong(null)
    setHint(0)
    setStep(step + 1)
    if (played.uci !== expected) setShown(next)
    if (played.uci !== expected || step + 1 === moves.length) {
      setFinish('solved')
      onFinish({ solved: true, hinted, mistaken })
    }
    return true
  }

  return {
    game,
    line,
    usersTurn,
    finish,
    wrong,
    hint,
    helped: hinted || mistaken,
    /** The move to find now, for hints. */
    expected: usersTurn ? (line.moves[step] ?? null) : null,
    play,
    askHint: () => {
      setHint(hint + 1)
      setHinted(true)
    },
    giveUp: () => {
      setWrong(null)
      setFinish('shown')
      setShown(goTo(line, step))
      onFinish({ solved: false, hinted, mistaken: true })
    },
    /** Looks back through the line once it is finished. */
    goToPly: (ply: number) => {
      setShown((current) => goTo(current ?? line, ply))
    },
    stepBy: (change: number) => {
      setShown((current) => {
        const from = current ?? goTo(line, step)
        return goTo(from, from.ply + change)
      })
    },
  }
}
