/// <reference lib="webworker" />
import { GIFEncoder, applyPalette, quantize, type GIFEncoderInstance } from 'gifenc'
import type { EncoderRequest, EncoderResponse } from '../types/gif'
import { pickQuantizeFormat } from '../utils/palette'

const ctx = self as unknown as DedicatedWorkerGlobalScope
const post = (msg: EncoderResponse, transfer: Transferable[] = []) => ctx.postMessage(msg, transfer)

let gif: GIFEncoderInstance | null = null
let width = 0
let height = 0
let delay = 100
let encoded = 0

ctx.onmessage = (e: MessageEvent<EncoderRequest>) => {
  const msg = e.data
  try {
    switch (msg.type) {
      case 'init': {
        gif = GIFEncoder()
        width = msg.width
        height = msg.height
        delay = msg.delay
        encoded = 0
        break
      }
      case 'frame': {
        if (!gif) throw new Error('encoder not initialized')
        // 프레임은 전달받은 순서대로 즉시 인코딩하고 버린다 (원본 RGBA 를 쌓아두지 않음)
        const rgba = new Uint8ClampedArray(msg.buffer)
        // 색 종류가 많은 프레임은 거친 히스토그램으로 팔레트를 만들어 속도를 지키고,
        // 픽셀을 팔레트에 맞추는 단계는 항상 정밀하게 한다
        const palette = quantize(rgba, 256, { format: pickQuantizeFormat(rgba) })
        const index = applyPalette(rgba, palette, 'rgb565')
        gif.writeFrame(index, width, height, { palette, delay, repeat: 0 })
        encoded += 1
        post({ type: 'progress', encoded })
        break
      }
      case 'finish': {
        if (!gif) throw new Error('encoder not initialized')
        gif.finish()
        const bytes = gif.bytes()
        gif = null
        post({ type: 'done', buffer: bytes.buffer }, [bytes.buffer])
        break
      }
    }
  } catch (err) {
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) })
  }
}
