import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  ConversionProgress,
  EncoderRequest,
  EncoderResponse,
  GifOptions,
  GifResult,
  TrimRange,
  VideoMeta,
} from '../types/gif'
import { extractFrames } from '../utils/frameExtractor'
import { buildTimestamps, frameDelay, outputSize } from '../utils/timestamps'

export type ConverterStatus = 'idle' | 'converting' | 'done' | 'error'

/** 워커가 아직 인코딩하지 못한 프레임이 이 수를 넘으면 추출을 잠시 멈춘다 */
const MAX_PENDING_FRAMES = 6

const isAbort = (err: unknown) => err instanceof DOMException && err.name === 'AbortError'

export function useGifConverter() {
  const [status, setStatus] = useState<ConverterStatus>('idle')
  const [progress, setProgress] = useState<ConversionProgress>({ done: 0, total: 0, ratio: 0 })
  const [result, setResult] = useState<GifResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  const convert = useCallback(
    async (src: string, meta: VideoMeta, range: TrimRange, options: GifOptions) => {
      abortRef.current?.abort()
      const ac = new AbortController()
      abortRef.current = ac
      const isCurrent = () => abortRef.current === ac

      const timestamps = buildTimestamps(range, options.fps, options.speed, options.mode)
      const { width, height } = outputSize(meta.width, meta.height, options.width)
      const total = timestamps.length

      setResult(null)
      setError(null)
      if (total === 0) {
        setStatus('error')
        setError('선택한 구간이 너무 짧습니다.')
        return
      }
      setStatus('converting')
      setProgress({ done: 0, total, ratio: 0 })

      const worker = new Worker(new URL('../workers/gifEncoder.worker.ts', import.meta.url), {
        type: 'module',
      })
      const send = (msg: EncoderRequest, transfer: Transferable[] = []) =>
        worker.postMessage(msg, transfer)

      let extracted = 0
      let encoded = 0
      let wake: (() => void) | null = null
      const report = () => {
        if (!isCurrent()) return
        // 추출과 인코딩을 절반씩 반영해 진행률이 부드럽게 오르도록 한다
        setProgress({ done: encoded, total, ratio: (extracted + encoded) / (2 * total) })
      }

      try {
        const encodedGif = new Promise<ArrayBuffer>((resolve, reject) => {
          worker.onmessage = (e: MessageEvent<EncoderResponse>) => {
            const msg = e.data
            if (msg.type === 'progress') {
              encoded = msg.encoded
              report()
              wake?.()
            } else if (msg.type === 'done') {
              resolve(msg.buffer)
            } else {
              reject(new Error(msg.message))
            }
          }
          worker.onerror = (e) => reject(new Error(e.message || 'GIF 인코더 오류'))
          ac.signal.addEventListener(
            'abort',
            () => {
              wake?.()
              reject(new DOMException('Aborted', 'AbortError'))
            },
            { once: true },
          )
        })
        // 추출 쪽이 먼저 실패했을 때 unhandled rejection 이 되지 않도록
        encodedGif.catch(() => {})

        send({ type: 'init', width, height, delay: frameDelay(options.fps) })

        const extraction = extractFrames({
          src,
          timestamps,
          width,
          height,
          signal: ac.signal,
          onFrame: async (index, image) => {
            const buffer = image.data.buffer as ArrayBuffer
            // Transferable 로 넘겨 복사 없이 워커로 이동
            send({ type: 'frame', index, buffer }, [buffer])
            extracted += 1
            report()
            while (extracted - encoded > MAX_PENDING_FRAMES && !ac.signal.aborted) {
              await new Promise<void>((r) => (wake = r))
            }
          },
        })
        // 추출 도중 워커가 실패/취소되면 즉시 빠져나온다
        await Promise.race([extraction, encodedGif.then(() => undefined)])

        send({ type: 'finish' })
        const buffer = await encodedGif
        if (!isCurrent()) return
        setResult({
          blob: new Blob([buffer], { type: 'image/gif' }),
          width,
          height,
          frameCount: total,
        })
        setProgress({ done: total, total, ratio: 1 })
        setStatus('done')
      } catch (err) {
        if (!isCurrent()) return
        if (isAbort(err) || ac.signal.aborted) {
          setStatus('idle')
        } else {
          setError(err instanceof Error ? err.message : '변환 중 알 수 없는 오류가 발생했습니다.')
          setStatus('error')
        }
      } finally {
        // 남아 있는 seek 루프 중단 + 워커 종료
        ac.abort()
        worker.terminate()
        if (isCurrent()) abortRef.current = null
      }
    },
    [],
  )

  const cancel = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    setStatus('idle')
  }, [])

  const reset = useCallback(() => {
    setResult(null)
    setError(null)
    setStatus('idle')
  }, [])

  useEffect(() => () => abortRef.current?.abort(), [])

  return { status, progress, result, error, convert, cancel, reset }
}
