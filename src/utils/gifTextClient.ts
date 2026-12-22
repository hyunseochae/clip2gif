import type { GifResult } from '../types/gif'
import type { GifTextRequest } from '../workers/gifText.worker'
import { runGifJob } from './gifJobClient'
import { renderTextOverlay } from './textRender'
import type { TextOverlay } from './textOverlay'

/**
 * GIF 의 모든 프레임에 텍스트를 넣은 새 GIF 를 Web Worker 에서 만든다.
 * @param onProgress 0..1
 */
export async function addTextToGif(
  source: GifResult,
  text: TextOverlay,
  onProgress: (ratio: number) => void,
  signal: AbortSignal,
): Promise<GifResult> {
  // 글자는 메인 스레드의 canvas 로 그린다 (기기 글꼴로 한글을 그릴 수 있도록)
  const overlay = renderTextOverlay(text, source.width, source.height).buffer as ArrayBuffer
  const buffer = await source.blob.arrayBuffer()
  if (signal.aborted) throw new DOMException('Aborted', 'AbortError')

  const worker = new Worker(new URL('../workers/gifText.worker.ts', import.meta.url), { type: 'module' })
  const request: GifTextRequest = { buffer, overlay }
  const { blob, frameCount } = await runGifJob(
    worker,
    request,
    [buffer, overlay],
    source.frameCount,
    onProgress,
    signal,
  )
  return { blob, width: source.width, height: source.height, frameCount }
}
