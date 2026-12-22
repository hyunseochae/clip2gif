/// <reference lib="webworker" />
import { overlayGifBytes } from '../utils/gifText'
import type { GifJobResponse } from '../utils/gifJobClient'

export type GifTextRequest = { buffer: ArrayBuffer; overlay: ArrayBuffer }

const ctx = self as unknown as DedicatedWorkerGlobalScope
const post = (msg: GifJobResponse, transfer: Transferable[] = []) => ctx.postMessage(msg, transfer)

ctx.onmessage = (e: MessageEvent<GifTextRequest>) => {
  try {
    const { buffer, overlay } = e.data
    const { bytes, frameCount } = overlayGifBytes(new Uint8Array(buffer), new Uint8ClampedArray(overlay), (done) =>
      post({ type: 'progress', done }),
    )
    post({ type: 'done', buffer: bytes.buffer, frameCount }, [bytes.buffer])
  } catch (err) {
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) })
  }
}
