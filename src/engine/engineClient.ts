import type { EngineLine } from '@/domain/evaluation'
import { opposite, turnOf } from '@/domain/position'
import { parseBestMove, parseInfo } from './uci'

/** The part of a Web Worker the client uses, so tests can supply another engine process. */
export interface EnginePort {
  postMessage: (message: string) => void
  onmessage: ((event: { data: unknown }) => void) | null
  onerror: ((event: { message?: string }) => void) | null
  terminate: () => void
}

export interface SearchRequest {
  /**
   * Identifies the game the position belongs to. When it changes, the engine is told to forget the
   * last game, so what it remembers can't colour an unrelated one.
   */
  gameId: string
  startFen: string
  /** Moves from the start position in UCI notation, so the engine knows about repetitions. */
  moves: string[]
  depth: number
  lines?: number
  /** Upper limit in milliseconds. */
  moveTime?: number
  /** Extra options for this search, such as a reduced playing strength. */
  options?: Record<string, string | number | boolean>
}

export interface SearchUpdate {
  depth: number
  lines: EngineLine[]
  nodesPerSecond: number
}

export interface SearchResult extends SearchUpdate {
  /** Null when there is no legal move. */
  bestMove: string | null
}

interface Job {
  request: SearchRequest
  onUpdate: ((update: SearchUpdate) => void) | undefined
  resolve: (result: SearchResult) => void
  reject: (error: Error) => void
  aborted: boolean
}

const defaults: Record<string, string | number | boolean> = {
  Hash: 32,
  MultiPV: 1,
  'Skill Level': 20,
  UCI_LimitStrength: false,
}

const START_TIMEOUT = 30_000
const STOP_TIMEOUT = 5_000

class EngineError extends Error {
  override name = 'EngineError'
}

export const isAbort = (error: unknown) =>
  error instanceof DOMException && error.name === 'AbortError'

/**
 * Runs searches one at a time. A cancelled search is stopped and its output thrown away before the
 * next begins, so a result always belongs to the position it was asked about.
 */
export class EngineClient {
  readonly #createPort: () => EnginePort
  #port: EnginePort | null = null
  #ready = false
  /** The game the engine was last prepared for. */
  #gameId: string | null = null
  #timer: ReturnType<typeof setTimeout> | undefined
  #queue: Job[] = []
  #active: Job | null = null
  #lines: EngineLine[] = []
  #nodesPerSecond = 0
  #applied: Record<string, string | number | boolean> = {}
  #disposed = false

  constructor(createPort: () => EnginePort) {
    this.#createPort = createPort
  }

  search(
    request: SearchRequest,
    { onUpdate, signal }: { onUpdate?: (update: SearchUpdate) => void; signal?: AbortSignal } = {},
  ): Promise<SearchResult> {
    return new Promise((resolve, reject) => {
      if (this.#disposed) {
        reject(new EngineError('The engine has been shut down.'))
        return
      }
      const abortError = () => new DOMException('Search cancelled', 'AbortError')
      if (signal?.aborted) {
        reject(abortError())
        return
      }
      const job: Job = { request, onUpdate, resolve, reject, aborted: false }
      signal?.addEventListener(
        'abort',
        () => {
          job.aborted = true
          reject(abortError())
          this.#queue = this.#queue.filter((queued) => queued !== job)
          // The engine still has to say it has stopped before the next search can start.
          if (this.#active === job && this.#ready) {
            this.#send('stop')
            this.#watch(STOP_TIMEOUT)
          }
        },
        { once: true },
      )
      this.#queue.push(job)
      this.#next()
    })
  }

  /** Ends the current search and worker. The next search starts a fresh one. */
  restart() {
    this.#fail(new DOMException('Engine restarted', 'AbortError'))
  }

  dispose() {
    this.#disposed = true
    this.#fail(new DOMException('Engine shut down', 'AbortError'))
    for (const job of this.#queue.splice(0)) {
      job.reject(new DOMException('Engine shut down', 'AbortError'))
    }
  }

  #send(command: string) {
    this.#port?.postMessage(command)
  }

  #watch(limit: number) {
    clearTimeout(this.#timer)
    this.#timer = setTimeout(() => {
      this.#fail(new EngineError('The engine stopped responding.'))
    }, limit)
  }

  #start() {
    this.#ready = false
    this.#gameId = null
    this.#applied = {}
    try {
      const port = this.#createPort()
      this.#port = port
      port.onmessage = ({ data }) => {
        if (this.#port === port && typeof data === 'string') this.#receive(data)
      }
      port.onerror = () => {
        if (this.#port === port) this.#fail(new EngineError('The engine stopped unexpectedly.'))
      }
      this.#watch(START_TIMEOUT)
      this.#send('uci')
    } catch {
      this.#fail(new EngineError('The engine couldn’t be started.'))
    }
  }

  /** Drops the worker and rejects the current search. The next search starts a fresh worker. */
  #fail(error: Error) {
    clearTimeout(this.#timer)
    this.#port?.terminate()
    this.#port = null
    this.#ready = false
    const job = this.#active
    this.#active = null
    job?.reject(error)
    if (!this.#disposed) this.#next()
  }

  #next() {
    if (this.#active) return
    const job = this.#queue.shift()
    if (!job) return
    this.#active = job
    if (this.#port) this.#prepare(job)
    else this.#start()
  }

  /** Starts the search, first clearing the engine's memory if this is a different game. */
  #prepare(job: Job) {
    const { gameId } = job.request
    if (this.#ready && this.#gameId === gameId) {
      this.#begin(job)
      return
    }
    this.#ready = false
    this.#gameId = gameId
    this.#lines = []
    this.#nodesPerSecond = 0
    this.#watch(START_TIMEOUT)
    this.#send('ucinewgame')
    // Clearing takes a moment. The engine answers this once it has finished.
    this.#send('isready')
  }

  #begin({ request }: Job) {
    this.#lines = []
    this.#nodesPerSecond = 0
    const options = { ...defaults, ...request.options, MultiPV: request.lines ?? 1 }
    for (const [name, value] of Object.entries(options)) {
      if (this.#applied[name] !== value) {
        this.#send(`setoption name ${name} value ${String(value)}`)
      }
    }
    this.#applied = options
    const moves = request.moves.length ? ` moves ${request.moves.join(' ')}` : ''
    this.#send(`position fen ${request.startFen}${moves}`)
    const time = request.moveTime ? ` movetime ${String(request.moveTime)}` : ''
    this.#send(`go depth ${String(request.depth)}${time}`)
  }

  #receive(message: string) {
    if (message === 'uciok') {
      if (this.#active) this.#prepare(this.#active)
      return
    }
    if (message === 'readyok') {
      clearTimeout(this.#timer)
      this.#ready = true
      const job = this.#active
      if (!job) return
      if (job.aborted) {
        this.#active = null
        this.#next()
      } else this.#prepare(job)
      return
    }
    const job = this.#active
    if (!job || !this.#ready) return

    const bestMove = parseBestMove(message)
    if (bestMove !== undefined) {
      clearTimeout(this.#timer)
      this.#active = null
      if (!job.aborted) job.resolve({ ...this.#snapshot(), bestMove })
      this.#next()
      return
    }
    if (job.aborted) return

    const start = turnOf(job.request.startFen)
    const turn = job.request.moves.length % 2 ? opposite(start) : start
    const info = parseInfo(message, turn)
    if (!info) return
    this.#lines[info.rank - 1] = { score: info.score, depth: info.depth, pv: info.pv }
    this.#nodesPerSecond = info.nodesPerSecond
    job.onUpdate?.(this.#snapshot())
  }

  #snapshot(): SearchUpdate {
    // Lines arrive one at a time. Partway through a depth, some may be missing, and an old line can
    // start with the same move as a new one above it, so keep only the first of each.
    const seen = new Set<string | undefined>()
    const lines = this.#lines.filter((line) => {
      const move = line.pv[0]
      if (seen.has(move)) return false
      seen.add(move)
      return true
    })
    return { lines, depth: lines[0]?.depth ?? 0, nodesPerSecond: this.#nodesPerSecond }
  }
}
