import { useCallback, useEffect, useRef, useState } from 'react'
import { Camera, RotateCcw, SwitchCamera, X } from 'lucide-react'
import {
  MAX_RECORD_SECONDS,
  MIN_RECORDING_BYTES,
  MIN_RECORD_SECONDS,
  baseMimeType,
  cameraErrorMessage,
  extensionForMime,
  pickRecorderMimeType,
} from '../utils/camera'
import ViewfinderCorners from './ViewfinderCorners'
import { focusRing, ghostButton } from './ui'

type Facing = 'environment' | 'user'
/** starting: 카메라 여는 중 / ready: 촬영 대기 / recording: 촬영 중 / saving: 영상 마무리 중 / error: 카메라를 열지 못함 */
type Phase = 'starting' | 'ready' | 'recording' | 'saving' | 'error'

interface Props {
  /** 촬영이 끝나면 영상 파일과 촬영 길이(초)를 넘겨준다 */
  onCapture: (file: File, duration: number) => void
  onClose: () => void
}

interface Session {
  /** true 면 녹화 결과를 버린다 (닫기, 카메라 전환, 오류) */
  discarded: boolean
  stoppedAt: number
}

const RING_RADIUS = 37
const RING_LENGTH = 2 * Math.PI * RING_RADIUS

const stopTracks = (stream: MediaStream) => stream.getTracks().forEach((track) => track.stop())

export default function CameraRecorder({ onCapture, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const sessionRef = useRef<Session | null>(null)
  const startedAtRef = useRef(0)

  // 휴대폰에서는 후면 카메라로 시작 (데스크톱 웹캠은 이 값을 무시한다)
  const [facing, setFacing] = useState<Facing>('environment')
  const [attempt, setAttempt] = useState(0)
  const [phase, setPhase] = useState<Phase>('starting')
  const [openError, setOpenError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [canFlip, setCanFlip] = useState(false)
  const [mirrored, setMirrored] = useState(false)

  // 카메라 열기. 방향을 바꾸거나 다시 시도할 때마다 새로 연다.
  useEffect(() => {
    let cancelled = false
    setPhase('starting')
    setOpenError(null)

    const open = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false, // GIF 에는 소리가 없으므로 마이크 권한은 요청하지 않는다
          video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
        })
        if (cancelled) {
          stopTracks(stream)
          return
        }
        streamRef.current = stream

        const track = stream.getVideoTracks()[0]
        // 전면 카메라와 웹캠은 거울처럼 보이도록 미리보기만 좌우 반전 (녹화 결과는 그대로)
        setMirrored(track?.getSettings().facingMode !== 'environment')
        track?.addEventListener('ended', () => {
          if (cancelled || recorderRef.current?.state === 'recording') return
          setOpenError('카메라 연결이 끊어졌어요.')
          setPhase('error')
        })

        const video = videoRef.current
        if (video) {
          video.srcObject = stream
          await video.play().catch(() => {})
        }
        const devices = await navigator.mediaDevices.enumerateDevices().catch(() => [])
        if (cancelled) return
        setCanFlip(devices.filter((device) => device.kind === 'videoinput').length > 1)
        setPhase('ready')
      } catch (err) {
        if (cancelled) return
        setOpenError(cameraErrorMessage(err))
        setPhase('error')
      }
    }
    void open()

    const video = videoRef.current
    return () => {
      cancelled = true
      // 진행 중이던 녹화는 버리고, 카메라를 반드시 끈다
      if (sessionRef.current) sessionRef.current.discarded = true
      const recorder = recorderRef.current
      if (recorder && recorder.state !== 'inactive') recorder.stop()
      recorderRef.current = null
      if (streamRef.current) stopTracks(streamRef.current)
      streamRef.current = null
      if (video) video.srcObject = null
    }
  }, [facing, attempt])

  const stop = useCallback(() => {
    const recorder = recorderRef.current
    if (!recorder || recorder.state !== 'recording') return
    if (sessionRef.current) sessionRef.current.stoppedAt = performance.now()
    setPhase('saving')
    recorder.stop()
  }, [])

  const start = () => {
    const stream = streamRef.current
    if (!stream || phase !== 'ready') return
    setNotice(null)

    const mimeType = pickRecorderMimeType((type) => MediaRecorder.isTypeSupported(type))
    let recorder: MediaRecorder
    try {
      recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
    } catch {
      setNotice('이 브라우저에서는 촬영을 시작할 수 없어요.')
      return
    }

    const session: Session = { discarded: false, stoppedAt: 0 }
    const chunks: Blob[] = []
    const fail = () => {
      setNotice('촬영이 제대로 되지 않았어요. 다시 시도해 주세요.')
      setPhase('ready')
    }

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data)
    }
    recorder.onstart = () => {
      startedAtRef.current = performance.now()
    }
    recorder.onerror = () => {
      if (session.discarded) return
      session.discarded = true
      if (recorder.state !== 'inactive') recorder.stop()
      fail()
    }
    recorder.onstop = () => {
      if (session.discarded) return
      const type = baseMimeType(recorder.mimeType || mimeType || chunks[0]?.type || 'video/webm')
      const blob = new Blob(chunks, { type })
      if (blob.size < MIN_RECORDING_BYTES) {
        fail()
        return
      }
      const duration = ((session.stoppedAt || performance.now()) - startedAtRef.current) / 1000
      const name = `camera-${Date.now()}.${extensionForMime(type)}`
      onCapture(new File([blob], name, { type }), duration)
    }

    sessionRef.current = session
    recorderRef.current = recorder
    startedAtRef.current = performance.now()
    setElapsed(0)
    setPhase('recording')
    recorder.start()
  }

  // 촬영 시간 표시 + 최대 길이에서 자동 종료.
  // (rAF 는 탭이 가려지면 멈추므로 타이머를 쓴다)
  useEffect(() => {
    if (phase !== 'recording') return
    const timer = setInterval(() => {
      const seconds = (performance.now() - startedAtRef.current) / 1000
      setElapsed(Math.min(MAX_RECORD_SECONDS, Math.floor(seconds * 10) / 10))
      if (seconds >= MAX_RECORD_SECONDS) stop()
    }, 50)
    return () => clearInterval(timer)
  }, [phase, stop])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const recording = phase === 'recording'
  const busy = phase === 'starting' || phase === 'saving'
  const shutterDisabled =
    busy || phase === 'error' || (recording && elapsed < MIN_RECORD_SECONDS)

  const hint = recording
    ? '한 번 더 누르면 촬영을 끝내고 편집 화면으로 넘어가요'
    : phase === 'saving'
      ? '영상을 준비하는 중…'
      : `버튼을 눌러 촬영을 시작하세요 · 최대 ${MAX_RECORD_SECONDS}초`

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="카메라로 촬영"
      className="fixed inset-0 z-50 flex flex-col bg-ink-950"
    >
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] lg:pt-5">
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-50 lg:text-lg">
          <Camera className="h-5 w-5 text-neon-mint" aria-hidden />
          지금 만들기
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="닫기"
          className={`flex h-10 w-10 items-center justify-center rounded-full ${ghostButton}`}
        >
          <X className="h-5 w-5" />
        </button>
      </header>

      <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 px-4">
        <div className="relative flex min-h-0 w-full items-center justify-center overflow-hidden rounded-3xl border border-white/10 bg-black">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className={`h-full w-full object-contain ${mirrored ? '-scale-x-100' : ''}`}
          />
          <ViewfinderCorners className={recording ? 'border-rose-400' : 'border-neon-mint/70'} />

          {(recording || phase === 'saving') && (
            <div className="absolute left-1/2 top-4 flex -translate-x-1/2 items-center gap-2 rounded-full bg-ink-950/70 px-3.5 py-1.5 text-sm font-semibold tabular-nums text-slate-50 backdrop-blur">
              <span
                aria-hidden
                className={`h-2.5 w-2.5 rounded-full bg-rose-500 ${recording ? 'animate-pulse' : ''}`}
              />
              {elapsed.toFixed(1)} / {MAX_RECORD_SECONDS}초
            </div>
          )}

          {phase === 'starting' && (
            <p className="absolute inset-0 flex items-center justify-center bg-black text-sm text-slate-400">
              카메라를 켜는 중…
            </p>
          )}

          {phase === 'error' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-ink-900 px-8 text-center">
              <p role="alert" className="text-sm leading-relaxed text-rose-200">
                {openError}
              </p>
              <button
                type="button"
                onClick={() => setAttempt((n) => n + 1)}
                className={`flex h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold ${ghostButton}`}
              >
                <RotateCcw className="h-4 w-4 text-neon-mint" aria-hidden />
                다시 시도
              </button>
            </div>
          )}
        </div>
      </div>

      <footer className="mx-auto w-full max-w-3xl px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
        <p
          role={notice ? 'alert' : undefined}
          className={`mb-3 text-center text-xs ${notice ? 'text-rose-300' : 'text-slate-400'}`}
        >
          {notice ?? hint}
        </p>
        <div className="grid grid-cols-3 items-center">
          <span />
          <div className="flex justify-center">
            <button
              type="button"
              onClick={recording ? stop : start}
              disabled={shutterDisabled}
              aria-label={recording ? '촬영 끝내기' : '촬영 시작'}
              className={`relative flex h-20 w-20 items-center justify-center rounded-full transition-opacity disabled:opacity-40 ${focusRing}`}
            >
              {/* 바깥 링: 촬영 중에는 남은 시간을 채워서 보여준다 */}
              <svg viewBox="0 0 80 80" aria-hidden className="absolute inset-0 h-full w-full -rotate-90">
                <circle cx="40" cy="40" r={RING_RADIUS} fill="none" strokeWidth="4" className="stroke-white/25" />
                <circle
                  cx="40"
                  cy="40"
                  r={RING_RADIUS}
                  fill="none"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={RING_LENGTH}
                  strokeDashoffset={RING_LENGTH * (1 - (recording ? elapsed / MAX_RECORD_SECONDS : 0))}
                  className="stroke-neon-mint"
                />
              </svg>
              <span
                className={`bg-rose-500 transition-all duration-200 ${
                  recording ? 'h-7 w-7 rounded-lg' : 'h-[3.75rem] w-[3.75rem] rounded-full'
                }`}
              />
            </button>
          </div>
          <div className="flex justify-end">
            {canFlip && (
              <button
                type="button"
                onClick={() => setFacing((f) => (f === 'environment' ? 'user' : 'environment'))}
                disabled={phase !== 'ready'}
                aria-label="카메라 전환"
                className={`flex h-12 w-12 items-center justify-center rounded-full ${ghostButton}`}
              >
                <SwitchCamera className="h-5 w-5" />
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  )
}
