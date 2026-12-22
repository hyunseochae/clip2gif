import { useEffect, useRef, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { Minus, Plus } from 'lucide-react'
import type { TrimRange } from '../types/gif'
import { formatTime } from '../utils/timeFormat'
import { MAX_DURATION, NUDGE_STEP, moveEnd, moveRange, moveStart } from '../utils/trim'
import { ghostButton, panel } from './ui'

export type TrimTarget = 'start' | 'end' | 'range'
/** drag: 드래그 중 / commit: 드래그 종료 또는 버튼·키보드 조정 */
export type TrimPhase = 'drag' | 'commit'

interface Props {
  duration: number
  range: TrimRange
  disabled?: boolean
  /** 재생 위치 표시용 (리렌더 없이 DOM 을 직접 갱신) */
  videoRef: RefObject<HTMLVideoElement | null>
  onChange: (range: TrimRange, target: TrimTarget, phase: TrimPhase) => void
}

interface DragState {
  target: TrimTarget
  pointerId: number
  startX: number
  origin: TrimRange
}

const apply = (target: TrimTarget, range: TrimRange, value: number, duration: number) =>
  target === 'start'
    ? moveStart(range, value, duration)
    : target === 'end'
      ? moveEnd(range, value, duration)
      : moveRange(range, value, duration)

export default function TimelineTrimmer({ duration, range, disabled, videoRef, onChange }: Props) {
  const trackRef = useRef<HTMLDivElement>(null)
  const playheadRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<DragState | null>(null)
  // 드래그 중 최신 구간 (pointermove 가 리렌더보다 자주 올 수 있음)
  const latestRef = useRef(range)
  useEffect(() => {
    latestRef.current = range
  }, [range])

  const pct = (t: number) => (duration > 0 ? (t / duration) * 100 : 0)

  // 재생 헤드
  useEffect(() => {
    let raf = 0
    const tick = () => {
      const video = videoRef.current
      const el = playheadRef.current
      if (video && el && duration > 0) {
        el.style.left = `${Math.min(100, (video.currentTime / duration) * 100)}%`
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [videoRef, duration])

  const onPointerDown = (target: TrimTarget) => (e: PointerEvent<HTMLElement>) => {
    if (disabled || dragRef.current) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = { target, pointerId: e.pointerId, startX: e.clientX, origin: range }
    latestRef.current = range
  }

  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    const drag = dragRef.current
    const track = trackRef.current
    if (!drag || drag.pointerId !== e.pointerId || !track) return
    const dt = ((e.clientX - drag.startX) / track.clientWidth) * duration
    const base = drag.target === 'end' ? drag.origin.end : drag.origin.start
    const next = apply(drag.target, latestRef.current, base + dt, duration)
    latestRef.current = next
    onChange(next, drag.target, 'drag')
  }

  const onPointerEnd = (e: PointerEvent<HTMLElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== e.pointerId) return
    dragRef.current = null
    onChange(latestRef.current, drag.target, 'commit')
  }

  const nudge = (target: 'start' | 'end', delta: number) => {
    if (disabled) return
    const value = (target === 'start' ? range.start : range.end) + delta
    onChange(apply(target, range, value, duration), target, 'commit')
  }

  const onKeyDown = (target: 'start' | 'end') => (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') nudge(target, -NUDGE_STEP)
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') nudge(target, NUDGE_STEP)
    else return
    e.preventDefault()
  }

  const dragEvents = (target: TrimTarget) => ({
    onPointerDown: onPointerDown(target),
    onPointerMove,
    onPointerUp: onPointerEnd,
    onPointerCancel: onPointerEnd,
  })

  const length = range.end - range.start
  const handleClass =
    'absolute inset-y-0 z-20 flex w-6 cursor-ew-resize touch-none items-center justify-center bg-neon-mint shadow-[0_0_16px_-2px_rgba(108,242,168,0.7)] outline-none focus-visible:ring-2 focus-visible:ring-white'
  const gripClass = 'h-6 w-1 rounded-full bg-ink-900/70'

  return (
    <section aria-label="구간 선택" className={`${panel} p-4 lg:p-5 ${disabled ? 'opacity-60' : ''}`}>
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="shrink-0 text-sm font-semibold text-slate-100">구간 선택</h2>
        <p className="text-right text-xs tabular-nums text-slate-400">
          <span className="font-semibold text-neon-mint">{length.toFixed(1)}초</span> / 최대{' '}
          {MAX_DURATION}초 · 전체 {formatTime(duration)}
        </p>
      </div>

      {/* 핸들이 양 끝에서 잘리지 않도록 핸들 너비(1.5rem)만큼 좌우 여백 */}
      <div className="select-none px-6">
        <div ref={trackRef} className="relative h-14 touch-none lg:h-16">
          {/* 트랙: 프레임이 늘어선 필름처럼 보이는 눈금 */}
          <div className="absolute inset-0 overflow-hidden rounded-md bg-ink-950/60 ring-1 ring-inset ring-white/10">
            <div className="absolute inset-0 bg-frames" />
          </div>

          {/* 선택 영역: 드래그하면 길이를 유지한 채 이동 */}
          <div
            {...dragEvents('range')}
            className="absolute inset-y-0 z-10 cursor-grab touch-none border-y-[3px] border-neon-mint bg-neon-mint/15 shadow-[0_0_18px_-4px_rgba(108,242,168,0.6)] active:cursor-grabbing"
            style={{ left: `${pct(range.start)}%`, width: `${pct(length)}%` }}
          />

          <div
            ref={playheadRef}
            className="pointer-events-none absolute inset-y-0 z-10 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)]"
          />

          <div
            {...dragEvents('start')}
            onKeyDown={onKeyDown('start')}
            role="slider"
            tabIndex={disabled ? -1 : 0}
            aria-label="시작 지점"
            aria-valuemin={0}
            aria-valuemax={duration}
            aria-valuenow={range.start}
            aria-valuetext={formatTime(range.start)}
            className={`${handleClass} -translate-x-full rounded-l-lg`}
            style={{ left: `${pct(range.start)}%` }}
          >
            <span className={gripClass} />
          </div>

          <div
            {...dragEvents('end')}
            onKeyDown={onKeyDown('end')}
            role="slider"
            tabIndex={disabled ? -1 : 0}
            aria-label="종료 지점"
            aria-valuemin={0}
            aria-valuemax={duration}
            aria-valuenow={range.end}
            aria-valuetext={formatTime(range.end)}
            className={`${handleClass} rounded-r-lg`}
            style={{ left: `${pct(range.end)}%` }}
          >
            <span className={gripClass} />
          </div>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Nudger label="시작" time={range.start} disabled={disabled} onNudge={(d) => nudge('start', d)} />
        <Nudger label="종료" time={range.end} disabled={disabled} onNudge={(d) => nudge('end', d)} />
      </div>
    </section>
  )
}

function Nudger(props: {
  label: string
  time: number
  disabled?: boolean
  onNudge: (delta: number) => void
}) {
  const { label, time, disabled, onNudge } = props
  const button = `flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${ghostButton}`
  return (
    <div className="flex items-center justify-between gap-1 lg:justify-center lg:gap-5">
      <button
        type="button"
        disabled={disabled}
        onClick={() => onNudge(-NUDGE_STEP)}
        aria-label={`${label} 지점 0.1초 앞으로`}
        className={button}
      >
        <Minus className="h-4 w-4" />
      </button>
      <div className="min-w-0 text-center">
        <div className="text-[11px] text-slate-400">{label}</div>
        <div className="text-sm font-semibold tabular-nums text-slate-50">{formatTime(time)}</div>
      </div>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onNudge(NUDGE_STEP)}
        aria-label={`${label} 지점 0.1초 뒤로`}
        className={button}
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  )
}
