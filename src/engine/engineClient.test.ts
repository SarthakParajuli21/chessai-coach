import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { START_FEN } from '@/domain/position'
import { EngineClient, type EnginePort } from './engineClient'

/** A stand-in engine that answers start-up commands and leaves searches to the test. */
class FakePort implements EnginePort {
  sent: string[] = []
  terminated = false
  onmessage: EnginePort['onmessage'] = null
  onerror: EnginePort['onerror'] = null
  postMessage(message: string) {
    this.sent.push(message)
    if (message === 'uci') this.say('uciok')
    if (message === 'isready') this.say('readyok')
  }
  say(data: string) {
    queueMicrotask(() => this.onmessage?.({ data }))
  }
  terminate() {
    this.terminated = true
  }
}

let ports: FakePort[]
let client: EngineClient
const request = (...moves: string[]) => ({ gameId: 'one', startFen: START_FEN, moves, depth: 10 })
const settle = () => vi.advanceTimersByTimeAsync(0)
const port = (index = 0) => {
  const found = ports[index]
  if (!found) throw new Error('No such worker')
  return found
}

beforeEach(() => {
  vi.useFakeTimers()
  ports = []
  client = new EngineClient(() => {
    const created = new FakePort()
    ports.push(created)
    return created
  })
})
afterEach(() => {
  client.dispose()
  vi.useRealTimers()
})

it('reports progress and the result, from White’s side', async () => {
  const onUpdate = vi.fn()
  const search = client.search(request('e2e4'), { onUpdate })
  await settle()
  expect(port().sent.slice(-2)).toEqual([`position fen ${START_FEN} moves e2e4`, 'go depth 10'])
  port().say('info depth 10 multipv 1 score cp 40 nps 1000 pv e7e5')
  port().say('bestmove e7e5')
  await expect(search).resolves.toMatchObject({
    bestMove: 'e7e5',
    depth: 10,
    lines: [{ score: { kind: 'cp', cp: -40 } }],
  })
  expect(onUpdate).toHaveBeenCalledTimes(1)
})

it('never reports two lines with the same move while a depth is half done', async () => {
  const onUpdate = vi.fn()
  const search = client.search({ ...request(), lines: 2 }, { onUpdate })
  await settle()
  port().say('info depth 5 multipv 1 score cp 30 pv e2e4')
  port().say('info depth 5 multipv 2 score cp 20 pv d2d4')
  port().say('info depth 6 multipv 1 score cp 25 pv d2d4')
  await settle()
  expect(onUpdate).toHaveBeenLastCalledWith(
    expect.objectContaining({ lines: [expect.objectContaining({ depth: 6, pv: ['d2d4'] })] }),
  )
  port().say('bestmove d2d4')
  await search
})

it('never gives a cancelled search’s output to the next one', async () => {
  const controller = new AbortController()
  const first = client.search(request(), { signal: controller.signal })
  const rejected = expect(first).rejects.toThrow('cancelled')
  await settle()
  controller.abort()
  await rejected
  const second = client.search(request('e2e4'))
  await settle()
  // The next search waits until the engine confirms that it has stopped.
  expect(port().sent.at(-1)).toBe('stop')
  port().say('info depth 9 multipv 1 score cp 999 pv d2d4')
  port().say('bestmove d2d4')
  await settle()
  expect(port().sent.at(-1)).toBe('go depth 10')
  port().say('info depth 10 multipv 1 score cp 5 pv c7c5')
  port().say('bestmove c7c5')
  await expect(second).resolves.toMatchObject({ bestMove: 'c7c5', lines: [{ pv: ['c7c5'] }] })
})

it('skips searches cancelled while waiting or starting', async () => {
  const controller = new AbortController()
  const first = client.search(request(), { signal: controller.signal })
  const rejected = expect(first).rejects.toThrow('cancelled')
  controller.abort()
  await rejected
  const second = client.search(request('d2d4'))
  await settle()
  expect(port().sent.filter((command) => command.startsWith('go'))).toHaveLength(1)
  port().say('bestmove d7d5')
  await expect(second).resolves.toMatchObject({ bestMove: 'd7d5' })
})

it('clears the engine’s memory between games, and only then', async () => {
  const finish = async (search: Promise<unknown>) => {
    await settle()
    port().say('bestmove e2e4')
    await search
  }
  const newGames = () => port().sent.filter((command) => command === 'ucinewgame').length
  await finish(client.search(request()))
  await finish(client.search(request('e2e4', 'e7e5')))
  expect(newGames()).toBe(1)

  const other = client.search({ ...request(), gameId: 'two' })
  await settle()
  expect(newGames()).toBe(2)
  // The position is only sent once the engine has confirmed that it is ready again.
  expect(port().sent.slice(-4)).toEqual([
    'ucinewgame',
    'isready',
    `position fen ${START_FEN}`,
    'go depth 10',
  ])
  await finish(other)
})

it('moves on when a search is cancelled while the engine clears its memory', async () => {
  const first = client.search(request())
  await settle()
  port().say('bestmove e2e4')
  await first
  const controller = new AbortController()
  const second = client.search({ ...request('a2a3'), gameId: 'two' }, { signal: controller.signal })
  const rejected = expect(second).rejects.toThrow('cancelled')
  controller.abort()
  await rejected
  const third = client.search({ ...request('d2d4'), gameId: 'three' })
  await settle()
  expect(port().sent.join()).not.toContain('a2a3')
  port().say('bestmove d7d5')
  await expect(third).resolves.toMatchObject({ bestMove: 'd7d5' })
})

it('recovers from a crash with a new worker', async () => {
  const crashed = client.search(request())
  const rejected = expect(crashed).rejects.toThrow('stopped unexpectedly')
  await settle()
  port().onerror?.({})
  await rejected
  expect(port().terminated).toBe(true)
  const retry = client.search(request())
  await settle()
  port(1).say('bestmove e2e4')
  await expect(retry).resolves.toMatchObject({ bestMove: 'e2e4' })
})

it('replaces a worker that ignores stop', async () => {
  const controller = new AbortController()
  const first = client.search(request(), { signal: controller.signal })
  const rejected = expect(first).rejects.toThrow('cancelled')
  await settle()
  controller.abort()
  await rejected
  const second = client.search(request())
  await vi.advanceTimersByTimeAsync(5000)
  expect(ports).toHaveLength(2)
  port(1).say('bestmove e2e4')
  await expect(second).resolves.toMatchObject({ bestMove: 'e2e4' })
})

it('puts back full strength after a limited search', async () => {
  const limited = client.search({
    ...request(),
    options: { UCI_LimitStrength: true, UCI_Elo: 1500 },
  })
  await settle()
  expect(port().sent).toContain('setoption name UCI_Elo value 1500')
  port().say('bestmove e2e4')
  await limited
  const full = client.search(request())
  await settle()
  expect(port().sent).toContain('setoption name UCI_LimitStrength value false')
  port().say('bestmove e2e4')
  await full
})

it('rejects everything when shut down', async () => {
  const running = expect(client.search(request())).rejects.toThrow('shut down')
  const waiting = expect(client.search(request())).rejects.toThrow('shut down')
  await settle()
  client.dispose()
  await Promise.all([running, waiting])
  await expect(client.search(request())).rejects.toThrow('shut down')
})

it('restarts with a fresh worker, and cancels the search that was running', async () => {
  const running = client.search(request())
  const cancelled = expect(running).rejects.toMatchObject({ name: 'AbortError' })
  await settle()
  client.restart()
  await cancelled
  expect(port().terminated).toBe(true)
  const next = client.search(request('e2e4'))
  await settle()
  // Anything the old worker still says is ignored.
  port(0).say('bestmove a2a3')
  port(1).say('info depth 10 multipv 1 score cp 10 pv e7e5')
  port(1).say('bestmove e7e5')
  await expect(next).resolves.toMatchObject({ bestMove: 'e7e5' })
  expect(ports).toHaveLength(2)
})
