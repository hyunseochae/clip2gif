export interface ExtractFramesOptions {
  /** 영상 object URL (해제 책임은 호출자에게 있음) */
  src: string
  timestamps: number[]
  width: number
  height: number
  signal?: AbortSignal
  /** 프레임 한 장을 뽑을 때마다 호출. Promise 를 반환하면 끝날 때까지 다음 seek 를 미룬다(백프레셔). */
  onFrame: (index: number, image: ImageData) => void | Promise<void>
}

const SEEK_TIMEOUT_MS = 8000
/** seeked 이후에도 새 프레임 표시 콜백이 오지 않을 때 기다리는 최대 시간 */
const PAINT_GRACE_MS = 50

const abortError = () => new DOMException('Aborted', 'AbortError')

/**
 * 미리보기와 분리된 숨김 <video> 를 timestamps 순서대로 seek 하며
 * 목표 해상도 canvas 에 그려 RGBA 프레임을 한 장씩 넘겨준다.
 * 프레임을 모아두지 않으므로 긴 영상/많은 프레임에서도 메모리 사용이 일정하다.
 */
export async function extractFrames(opts: ExtractFramesOptions): Promise<void> {
  const { src, timestamps, width, height, signal, onFrame } = opts
  const video = await openVideo(src, signal)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('Canvas 2D 컨텍스트를 만들 수 없습니다.')

    const lastSeekable = Math.max(0, video.duration - 0.001)
    for (let i = 0; i < timestamps.length; i++) {
      if (signal?.aborted) throw abortError()
      await seekTo(video, Math.min(timestamps[i], lastSeekable), signal)
      ctx.drawImage(video, 0, 0, width, height)
      await onFrame(i, ctx.getImageData(0, 0, width, height))
    }
    // canvas 백킹 스토어 즉시 반환 (iOS Safari 의 canvas 메모리 한도 대응)
    canvas.width = 0
    canvas.height = 0
  } finally {
    disposeVideo(video)
  }
}

function openVideo(src: string, signal?: AbortSignal): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError())

    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    video.setAttribute('playsinline', '')
    video.setAttribute('muted', '')
    video.preload = 'auto'
    // iOS Safari 는 DOM 에 없는 video 의 프레임을 디코딩하지 않는 경우가 있어 보이지 않게 붙여 둔다
    Object.assign(video.style, {
      position: 'fixed',
      left: '0',
      top: '0',
      width: '1px',
      height: '1px',
      opacity: '0',
      pointerEvents: 'none',
    })

    const cleanup = () => {
      video.removeEventListener('loadeddata', onLoaded)
      video.removeEventListener('error', onError)
      signal?.removeEventListener('abort', onAbort)
    }
    const onLoaded = async () => {
      cleanup()
      // iOS: 한 번 재생을 시작해야 seek 한 프레임이 canvas 에 그려진다
      try {
        await video.play()
        video.pause()
      } catch {
        /* 자동재생이 막혀도 seek 는 시도한다 */
      }
      resolve(video)
    }
    const onError = () => {
      cleanup()
      disposeVideo(video)
      reject(new Error('영상을 디코딩할 수 없습니다.'))
    }
    const onAbort = () => {
      cleanup()
      disposeVideo(video)
      reject(abortError())
    }
    video.addEventListener('loadeddata', onLoaded)
    video.addEventListener('error', onError)
    signal?.addEventListener('abort', onAbort)

    document.body.appendChild(video)
    video.src = src
    video.load()
  })
}

function seekTo(video: HTMLVideoElement, time: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError())
    // 같은 위치면 seeked 가 발생하지 않으므로 현재 프레임을 그대로 쓴다
    if (!video.seeking && Math.abs(video.currentTime - time) < 1e-3) return resolve()

    const hasFrameCallback = typeof video.requestVideoFrameCallback === 'function'
    let seeked = false
    let painted = !hasFrameCallback
    let settled = false
    let graceTimer: ReturnType<typeof setTimeout> | undefined

    const finish = (err?: unknown) => {
      if (settled) return
      settled = true
      clearTimeout(graceTimer)
      clearTimeout(hardTimer)
      video.removeEventListener('seeked', onSeeked)
      video.removeEventListener('error', onError)
      signal?.removeEventListener('abort', onAbort)
      if (err) reject(err)
      else resolve()
    }
    const check = () => {
      if (seeked && painted) finish()
    }
    const onSeeked = () => {
      seeked = true
      if (!painted) {
        graceTimer = setTimeout(() => {
          painted = true
          check()
        }, PAINT_GRACE_MS)
      }
      check()
    }
    const onError = () => finish(new Error('프레임을 추출하는 중 오류가 발생했습니다.'))
    const onAbort = () => finish(abortError())
    // 드물게 seeked 가 오지 않는 경우 현재 프레임으로 계속 진행
    const hardTimer = setTimeout(() => finish(), SEEK_TIMEOUT_MS)

    video.addEventListener('seeked', onSeeked)
    video.addEventListener('error', onError)
    signal?.addEventListener('abort', onAbort)
    if (hasFrameCallback) {
      // Safari 는 seeked 직후 drawImage 가 이전 프레임을 그리는 경우가 있어 실제 표시 시점까지 기다린다
      video.requestVideoFrameCallback(() => {
        painted = true
        check()
      })
    }
    video.currentTime = time
  })
}

function disposeVideo(video: HTMLVideoElement) {
  video.pause()
  video.removeAttribute('src')
  video.load()
  video.remove()
}
