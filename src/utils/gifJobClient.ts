// 완성된 GIF 를 Web Worker 에서 다시 만드는 작업(자르기, 텍스트 넣기)의 공통 실행부

/** 워커가 돌려주는 메시지 (자르기·텍스트 워커 공통) */
export type GifJobResponse =
  | { type: 'progress'; done: number }
  | { type: 'done'; buffer: ArrayBuffer; frameCount: number }
  | { type: 'error'; message: string }

/**
 * 워커에 요청을 보내고 결과 GIF 바이트를 기다린다. 끝나거나 취소되면 워커를 종료한다.
 * @param transfer 복사 없이 넘길 버퍼들
 * @param totalFrames 진행률 계산용 전체 프레임 수
 * @param onProgress 0..1
 */
export async function runGifJob(
  worker: Worker,
  request: unknown,
  transfer: Transferable[],
  totalFrames: number,
  onProgress: (ratio: number) => void,
  signal: AbortSignal,
): Promise<{ blob: Blob; frameCount: number }> {
  try {
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError')
    return await new Promise((resolve, reject) => {
      worker.onmessage = (e: MessageEvent<GifJobResponse>) => {
        const msg = e.data
        if (msg.type === 'progress') {
          onProgress(Math.min(1, msg.done / Math.max(1, totalFrames)))
        } else if (msg.type === 'done') {
          resolve({ blob: new Blob([msg.buffer], { type: 'image/gif' }), frameCount: msg.frameCount })
        } else {
          reject(new Error(msg.message))
        }
      }
      worker.onerror = (e) => reject(new Error(e.message || 'GIF 처리 오류'))
      signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), {
        once: true,
      })
      worker.postMessage(request, transfer)
    })
  } finally {
    worker.terminate()
  }
}
