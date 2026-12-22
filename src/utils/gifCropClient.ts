import type { GifResult } from '../types/gif'
import type { GifCropRequest } from '../workers/gifCrop.worker'
import type { CropRect } from './crop'
import { runGifJob } from './gifJobClient'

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

  const worker = new Worker(new URL('../workers/gifCrop.worker.ts', import.meta.url), { type: 'module' })
  const request: GifCropRequest = { buffer, rect }
  // 복사 없이 워커로 넘긴다 (원본 Blob 은 그대로 남는다)
  const { blob, frameCount } = await runGifJob(worker, request, [buffer], source.frameCount, onProgress, signal)
  return { blob, width: rect.width, height: rect.height, frameCount }
}
