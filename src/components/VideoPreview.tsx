import { useEffect, useState, type RefObject } from 'react'
import { Pause, Play } from 'lucide-react'
import type { TrimRange, VideoMeta } from '../types/gif'
import { focusRing } from './ui'

interface Props {
  videoRef: RefObject<HTMLVideoElement | null>
  src: string
  /** 메타데이터를 읽기 전에는 null */
  range: TrimRange | null
  speed: number
  /** 변환 중에는 미리보기를 멈춰 디코더를 양보한다 */
  suspended: boolean
  /** 직접 촬영한 영상의 길이(초). 브라우저가 길이를 알려주지 않을 때 대신 쓴다. */
  durationHint?: number | null
  onMeta: (meta: VideoMeta) => void
  onError: () => void
}

export default function VideoPreview({
  videoRef,
  src,
  range,
  speed,
  suspended,
  durationHint,
  onMeta,
  onError,
}: Props) {
  const [playing, setPlaying] = useState(false)
  const ready = range !== null
  const start = range?.start ?? 0
  const end = range?.end ?? 0

  // 선택 구간 루프: timeupdate 는 초당 4회 정도라 끝 지점을 넘기기 쉬워 rAF 로도 함께 확인한다
  useEffect(() => {
    const video = videoRef.current
    if (!video || !ready) return
    let raf = 0
    const check = () => {
      if (!video.paused && (video.currentTime >= end || video.currentTime < start - 0.25)) {
        video.currentTime = start
      }
    }
    const tick = () => {
      check()
      raf = requestAnimationFrame(tick)
    }
    const onEnded = () => {
      video.currentTime = start
      void video.play().catch(() => {})
    }
    raf = requestAnimationFrame(tick)
    video.addEventListener('timeupdate', check)
    video.addEventListener('ended', onEnded)
    return () => {
      cancelAnimationFrame(raf)
      video.removeEventListener('timeupdate', check)
      video.removeEventListener('ended', onEnded)
    }
  }, [videoRef, start, end, ready])

  useEffect(() => {
    const video = videoRef.current
    if (video) video.playbackRate = speed
  }, [videoRef, speed, src, ready])

  useEffect(() => {
    const video = videoRef.current
    if (!video || !ready) return
    if (suspended) video.pause()
    else void video.play().catch(() => {})
  }, [videoRef, suspended, ready])

  const toggle = () => {
    const video = videoRef.current
    if (!video || suspended) return
    if (video.paused) {
      if (video.currentTime >= end || video.currentTime < start) video.currentTime = start
      void video.play().catch(() => {})
    } else {
      video.pause()
    }
  }

  const handleLoadedMetadata = () => {
    const video = videoRef.current
    if (!video) return
    const emit = (duration: number) => {
      if (!video.videoWidth || !video.videoHeight || !Number.isFinite(duration) || duration <= 0) {
        onError()
        return
      }
      onMeta({ duration, width: video.videoWidth, height: video.videoHeight })
    }
    if (Number.isFinite(video.duration)) {
      emit(video.duration)
      return
    }
    // MediaRecorder 로 만든 WebM 등은 duration 이 Infinity 로 나온다.
    // 직접 촬영한 영상이면 측정해 둔 길이를 쓰고,
    if (durationHint) {
      emit(durationHint)
      return
    }
    // 아니면 끝으로 seek 해서 실제 길이를 얻는다
    const onDurationChange = () => {
      if (!Number.isFinite(video.duration)) return
      video.removeEventListener('durationchange', onDurationChange)
      video.currentTime = 0
      emit(video.duration)
    }
    video.addEventListener('durationchange', onDurationChange)
    video.currentTime = 1e101
  }

  return (
    <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-black shadow-glass">
      <video
        ref={videoRef}
        src={src}
        playsInline
        muted
        autoPlay
        preload="auto"
        onLoadedMetadata={handleLoadedMetadata}
        onError={onError}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onClick={toggle}
        className="mx-auto block max-h-[42vh] w-full object-contain lg:max-h-[58vh]"
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? '일시정지' : '재생'}
        className={`absolute bottom-2.5 left-2.5 flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-ink-950/60 text-neon-mint backdrop-blur active:bg-ink-950/80 ${focusRing}`}
      >
        {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 translate-x-px" />}
      </button>
    </div>
  )
}
