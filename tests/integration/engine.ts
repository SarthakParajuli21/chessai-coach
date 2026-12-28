import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { createInterface } from 'node:readline'
import type { EnginePort } from '@/engine/engineClient'

const script = createRequire(import.meta.url).resolve('stockfish/bin/stockfish-19-lite-single.js')

/** The same Stockfish build the app ships, run as a process in place of a Web Worker. */
export function createPort(): EnginePort {
  const child = spawn(process.execPath, [script])
  const port: EnginePort = {
    onmessage: null,
    onerror: null,
    postMessage: (message) => child.stdin.write(`${message}\n`),
    terminate: () => child.kill(),
  }
  createInterface({ input: child.stdout }).on('line', (data) => port.onmessage?.({ data }))
  child.on('exit', (code) => {
    if (code) port.onerror?.({ message: `Exited with ${String(code)}` })
  })
  return port
}
