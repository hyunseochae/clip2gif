import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Check, X } from 'lucide-react'
import type { GifResult } from '../types/gif'
import {
  ASPECT_PRESETS,
  fitAspect,
  fullCrop,
  moveCrop,
  resizeCrop,
  roundCrop,
  type AspectId,
  type CropHandle,
  type CropRect,
} from '../utils/crop'
import { focusRing, ghostButton, primaryButton } from './ui'

interface Props {
  /** 자를 대상 (항상 자르기 전 원본 GIF) */
  source: GifResult
  /** 이전에 적용한 영역. 없으면 전체에서 시작. */
  initialRect: CropRect | null
  /** 처리 중이면 진행률(0..1), 아니면 null */
  progress: number | null
  error: string | null
  onApply: (rect: CropRect) => void
  onCancel: () => void
}

interface DragState {
  mode: 'move' | CropHandle
  pointerId: number
  startX: number
  startY: number
  origin: CropRect
}

const HANDLES: { id: CropHandle; position: string; bracket: string; label: string }[] = [
  { id: 'nw', position: 'left-0 top-0', bracket: 'border-l-[3px] border-t-[3px] rounded-tl', label: '왼쪽 위 모서리' },
  { id: 'ne', position: 'left-full top-0', bracket: 'border-r-[3px] border-t-[3px] rounded-tr -translate-x-full', label: '오른쪽 위 모서리' },
  { id: 'sw', position: 'left-0 top-full', bracket: 'border-b-[3px] border-l-[3px] rounded-bl -translate-y-full', label: '왼쪽 아래 모서리' },
  { id: 'se', position: 'left-full top-full', bracket: 'border-b-[3px] border-r-[3px] rounded-br -translate-x-full -translate-y-full', label: '오른쪽 아래 모서리' },
]

/** 작은 GIF 는 다루기 쉽게 이 배율까지 키워서 보여준다 */
const MAX_UPSCALE = 2
const KEY_STEP = 4

export default function GifCropper({ source, initialRect, progress, error, onApply, onCancel }: Props) {
  const bounds = { width: source.width, height: source.height }
  const [rect, setRect] = useState<CropRect>(initialRect ?? fullCrop(bounds))
  const [aspect, setAspect] = useState<AspectId>('free')
  const [url, setUrl] = useState<string | null>(null)
  const [scale, setScale] = useState(0)
  const areaRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<DragState | null>(null)

  const busy = progress !== null
  const ratio = ASPECT_PRESETS.find((p) => p.id === aspect)?.ratio ?? null
  const rounded = roundCrop(rect, bounds)

  useEffect(() => {
    const objectUrl = URL.createObjectURL(source.blob)
    setUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [source])

  // 남는 공간에 맞춰 GIF 표시 배율을 정한다
  useLayoutEffect(() => {
    const area = areaRef.current
    if (!area) return
    const measure = () => {
      const fit = Math.min(area.clientWidth / source.width, area.clientHeight / source.height)
      setScale(Math.max(0, Math.min(fit, MAX_UPSCALE)))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(area)
    return () => observer.disconnect()
  }, [source.width, source.height])

  const selectAspect = (id: AspectId) => {
    if (busy) return
    setAspect(id)
    const preset = ASPECT_PRESETS.find((p) => p.id === id)
    if (preset?.ratio) setRect(fitAspect(bounds, preset.ratio))
  }

  const onPointerDown = (mode: DragState['mode']) => (e: PointerEvent<HTMLElement>) => {
    if (busy || dragRef.current) return
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = { mode, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, origin: rect }
  }

  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== e.pointerId || scale <= 0) return
    // 화면 픽셀 이동량을 GIF 픽셀로 환산
    const dx = (e.clientX - drag.startX) / scale
    const dy = (e.clientY - drag.startY) / scale
    setRect(
      drag.mode === 'move'
        ? moveCrop(drag.origin, dx, dy, bounds)
        : resizeCrop(drag.origin, drag.mode, dx, dy, bounds, ratio),
    )
  }

  const onPointerEnd = (e: PointerEvent<HTMLElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) dragRef.current = null
  }

  const dragEvents = (mode: DragState['mode']) => ({
    onPointerDown: onPointerDown(mode),
    onPointerMove,
    onPointerUp: onPointerEnd,
    onPointerCancel: onPointerEnd,
  })

  const onKeyDown = (e: KeyboardEvent) => {
    if (busy) return
    const step = e.shiftKey ? KEY_STEP * 4 : KEY_STEP
    const delta: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }
    const d = delta[e.key]
    if (!d) return
    e.preventDefault()
    setRect((r) => moveCrop(r, d[0], d[1], bounds))
  }

  const box = {
    left: rect.x * scale,
    top: rect.y * scale,
    width: rect.width * scale,
    height: rect.height * scale,
  }
  const percent = Math.round((progress ?? 0) * 100)

  return (
    <>
      <header className="mx-auto flex w-full max-w-xl items-center justify-between px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] lg:max-w-none lg:px-6 lg:pt-5">
        <h2 className="text-base font-semibold text-slate-50 lg:text-lg">GIF 자르기</h2>
        <p className="text-sm tabular-nums text-slate-400">
          <span className="font-semibold text-neon-mint">
            {rounded.width}×{rounded.height}
          </span>{' '}
          px
        </p>
      </header>

      {/* 모서리 핸들이 화면 밖으로 잘리지 않도록 여백을 둔다 */}
      <div className="flex min-h-0 flex-1 px-7 py-6 lg:h-[56vh] lg:w-[46rem] lg:max-w-full lg:flex-none">
        <div ref={areaRef} className="flex min-h-0 min-w-0 flex-1 items-center justify-center">
          {url && scale > 0 && (
            <div
              className={`relative shrink-0 select-none ${busy ? 'opacity-60' : ''}`}
              style={{ width: source.width * scale, height: source.height * scale }}
            >
              <img
                src={url}
                alt="자를 GIF"
                draggable={false}
                className="pointer-events-none h-full w-full rounded-lg"
              />

              {/* 선택 영역 바깥을 어둡게 */}
              <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-lg">
                <div className="absolute shadow-[0_0_0_9999px_rgba(11,17,23,0.72)]" style={box} />
              </div>

              {/* 선택 영역: 끌어서 이동 */}
              <div
                {...dragEvents('move')}
                onKeyDown={onKeyDown}
                role="group"
                tabIndex={busy ? -1 : 0}
                aria-label={`자르기 영역 ${rounded.width}×${rounded.height}, 방향키로 이동`}
                className={`absolute cursor-move touch-none border-2 border-neon-mint shadow-[0_0_18px_-4px_rgba(108,242,168,0.7)] ${focusRing}`}
                style={box}
              >
                {/* 3분할 안내선 */}
                <span className="pointer-events-none absolute inset-y-0 left-1/3 w-px bg-white/25" />
                <span className="pointer-events-none absolute inset-y-0 left-2/3 w-px bg-white/25" />
                <span className="pointer-events-none absolute inset-x-0 top-1/3 h-px bg-white/25" />
                <span className="pointer-events-none absolute inset-x-0 top-2/3 h-px bg-white/25" />

                {/* 모서리 핸들: 터치하기 쉽게 44px 영역, 끌어서 크기 조절 */}
                {HANDLES.map((handle) => (
                  <span
                    key={handle.id}
                    {...dragEvents(handle.id)}
                    role="button"
                    aria-label={`${handle.label} 크기 조절`}
                    className={`absolute h-11 w-11 -translate-x-1/2 -translate-y-1/2 touch-none ${handle.position} ${
                      handle.id === 'nw' || handle.id === 'se' ? 'cursor-nwse-resize' : 'cursor-nesw-resize'
                    }`}
                  >
                    <span
                      className={`pointer-events-none absolute left-1/2 top-1/2 h-4 w-4 border-neon-mint ${handle.bracket}`}
                    />
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <footer className="mx-auto w-full max-w-xl px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-1 lg:px-6 lg:pb-6">
        <div role="radiogroup" aria-label="비율" className="mb-3 flex justify-center gap-1.5">
          {ASPECT_PRESETS.map((preset) => {
            const selected = preset.id === aspect
            return (
              <button
                key={preset.id}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={busy}
                onClick={() => selectAspect(preset.id)}
                className={`h-10 min-w-[3.25rem] rounded-full px-3 text-sm transition-colors disabled:opacity-50 ${focusRing} ${
                  selected
                    ? 'bg-neon-mint/[0.14] font-semibold text-neon-mint shadow-glow'
                    : 'bg-white/[0.06] font-medium text-slate-300 hover:bg-white/10 active:bg-white/[0.14]'
                }`}
              >
                {preset.label}
              </button>
            )
          })}
        </div>

        {error && (
          <p role="alert" className="mb-2 text-center text-xs text-rose-300">
            {error}
          </p>
        )}

        <div className="flex gap-3">
          <button
            type="button"
            onClick={onCancel}
            className={`flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl text-base font-semibold ${ghostButton}`}
          >
            <X className="h-5 w-5" aria-hidden />
            취소
          </button>
          <button
            type="button"
            onClick={() => onApply(rounded)}
            disabled={busy}
            className={`relative flex h-14 flex-[1.4] items-center justify-center gap-2 overflow-hidden rounded-2xl text-base disabled:opacity-100 ${primaryButton}`}
          >
            {busy ? (
              <>
                {/* 버튼 자체를 진행 막대로 쓴다 */}
                <span
                  aria-hidden
                  className="absolute inset-y-0 left-0 bg-ink-950/20 transition-[width] duration-150"
                  style={{ width: `${percent}%` }}
                />
                <span className="relative tabular-nums">자르는 중… {percent}%</span>
              </>
            ) : (
              <>
                <Check className="h-5 w-5" aria-hidden />
                이대로 자르기
              </>
            )}
          </button>
        </div>
      </footer>
    </>
  )
}
