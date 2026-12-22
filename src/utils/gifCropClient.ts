import type { GifResult } from '../types/gif'
import type { GifCropRequest, GifCropResponse } from '../workers/gifCrop.worker'
import type { CropRect } from './crop'

/**
 * 완성된 GIF 를 Web Worker 에서 잘라 새 GIF 를 돌려준다.
 * @param rect 정수 픽셀 좌표 (roundCrop 결과)
 * @param onProgress 0..1
 */
export async function cropGif(
  source: GifResult,
  rect: CropRect,
  onProgress: (ratio: number) => void,
  signal: AbortSignal,
): Promise<GifResult> {
  const buffer = await source.blob.arrayBuffer()
  if (signal.aborted) throw new DOMException('Aborted', 'AbortError')

  const worker = new Worker(new URL('../workers/gifCrop.worker.ts', import.meta.url), {
    type: 'module',
  })
  try {
    return await new Promise<GifResult>((resolve, reject) => {
      worker.onmessage = (e: MessageEvent<GifCropResponse>) => {
        const msg = e.data
        if (msg.type === 'progress') {
          onProgress(Math.min(1, msg.done / Math.max(1, source.frameCount)))
        } else if (msg.type === 'done') {
          resolve({
            blob: new Blob([msg.buffer], { type: 'image/gif' }),
            width: rect.width,
            height: rect.height,
            frameCount: msg.frameCount,
          })
        } else {
          reject(new Error(msg.message))
        }
      }
      worker.onerror = (e) => reject(new Error(e.message || 'GIF 자르기 오류'))
      signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), {
        once: true,
      })
      const request: GifCropRequest = { buffer, rect }
      // 복사 없이 워커로 넘긴다 (원본 Blob 은 그대로 남는다)
      worker.postMessage(request, [buffer])
    })
  } finally {
    worker.terminate()
  }
}
