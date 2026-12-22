/// <reference lib="webworker" />
import type { CropRect } from '../utils/crop'
import { cropGifBytes } from '../utils/gifCrop'

export type GifCropRequest = { buffer: ArrayBuffer; rect: CropRect }
export type GifCropResponse =
  | { type: 'progress'; done: number }
  | { type: 'done'; buffer: ArrayBuffer; frameCount: number }
  | { type: 'error'; message: string }

const ctx = self as unknown as DedicatedWorkerGlobalScope
const post = (msg: GifCropResponse, transfer: Transferable[] = []) => ctx.postMessage(msg, transfer)

ctx.onmessage = (e: MessageEvent<GifCropRequest>) => {
  try {
    const { buffer, rect } = e.data
    const { bytes, frameCount } = cropGifBytes(new Uint8Array(buffer), rect, (done) =>
      post({ type: 'progress', done }),
    )
    post({ type: 'done', buffer: bytes.buffer, frameCount }, [bytes.buffer])
  } catch (err) {
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) })
  }
}
