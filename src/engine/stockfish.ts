import scriptUrl from 'stockfish/bin/stockfish-19-lite-single.js?url'
import wasmUrl from 'stockfish/bin/stockfish-19-lite-single.wasm?url'
import { EngineClient, type EnginePort } from './engineClient'

export const ENGINE_NAME = 'Stockfish 19 Lite'

/** Stockfish in its own Web Worker. The build reads the location of its WASM file from the hash. */
export function createStockfish() {
  return new EngineClient(() => {
    const script = new URL(scriptUrl, document.baseURI)
    script.hash = encodeURIComponent(new URL(wasmUrl, document.baseURI).href)
    return new Worker(script) as EnginePort
  })
}
