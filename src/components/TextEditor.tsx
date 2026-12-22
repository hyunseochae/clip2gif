import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Check, Trash2, Type, X } from 'lucide-react'
import type { GifResult } from '../types/gif'
import { drawTextOverlay, type DrawnText } from '../utils/textRender'
import {
  DEFAULT_TEXT_OVERLAY,
  MAX_TEXT_LENGTH,
  TEXT_COLORS,
  TEXT_SIZE_MAX,
  TEXT_SIZE_MIN,
  clampTextCenter,
  type TextOverlay,
} from '../utils/textOverlay'
import { focusRing, ghostButton, primaryButton } from './ui'

interface Props {
  /** 텍스트를 넣을 GIF (자르기까지 적용된 것) */
  source: GifResult
  /** 이전에 넣은 텍스트. 없으면 새로 시작. */
  initial: TextOverlay | null
  /** 처리 중이면 진행률(0..1), 아니면 null */
  progress: number | null
  error: string | null
  /** null 이면 텍스트 빼기 */
  onApply: (overlay: TextOverlay | null) => void
  onCancel: () => void
}

interface DragState {
  pointerId: number
  startX: number
  startY: number
  origin: { x: number; y: number }
}

/** 작은 GIF 는 다루기 쉽게 이 배율까지 키워서 보여준다 */
const MAX_UPSCALE = 2
/** 방향키 한 번에 움직이는 거리 (GIF 크기 대비) */
const KEY_STEP = 0.02

export default function TextEditor({ source, initial, progress, error, onApply, onCancel }: Props) {
  const [overlay, setOverlay] = useState<TextOverlay>(initial ?? DEFAULT_TEXT_OVERLAY)
  const [url, setUrl] = useState<string | null>(null)
  const [scale, setScale] = useState(0)
  const [drawn, setDrawn] = useState<DrawnText | null>(null)
  const areaRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const dragRef = useRef<DragState | null>(null)

  const busy = progress !== null
  const hasText = overlay.text.trim() !== ''
  const gif = { width: source.width, height: source.height }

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

  // 미리보기: GIF 에 넣을 때와 같은 함수로 GIF 원래 크기에 그리고, CSS 로 확대·축소해 보여준다
  useLayoutEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || scale <= 0) return
    setDrawn(drawTextOverlay(canvas, overlay, source.width, source.height))
  }, [overlay, source.width, source.height, scale])

  const update = (patch: Partial<TextOverlay>) => setOverlay((o) => ({ ...o, ...patch }))

  /** 글 상자가 GIF 밖으로 나가지 않게 제한한 위치 */
  const clampCenter = (x: number, y: number) =>
    drawn ? clampTextCenter(x, y, { width: drawn.layout.boxWidth, height: drawn.layout.boxHeight }, gif) : { x, y }

  // 미리보기 어디를 끌어도 글자가 따라 움직인다 (작은 글자도 손가락으로 옮기기 쉽게)
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (busy || !hasText || dragRef.current) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    // 화면 끝에 붙어 있던 글자도 바로 움직이도록, 실제로 그려진 위치에서 시작한다
    const origin = drawn?.center ?? { x: overlay.x, y: overlay.y }
    dragRef.current = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, origin }
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== e.pointerId || scale <= 0) return
    const dx = (e.clientX - drag.startX) / scale / source.width
    const dy = (e.clientY - drag.startY) / scale / source.height
    update(clampCenter(drag.origin.x + dx, drag.origin.y + dy))
  }

  const onPointerEnd = (e: PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) dragRef.current = null
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (busy || !hasText) return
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
    const from = drawn?.center ?? overlay
    update(clampCenter(from.x + d[0], from.y + d[1]))
  }

  // 글 상자 안내선 (화면 좌표)
  const box =
    drawn && hasText
      ? {
          left: (drawn.center.x * source.width - drawn.layout.boxWidth / 2) * scale,
          top: (drawn.center.y * source.height - drawn.layout.boxHeight / 2) * scale,
          width: drawn.layout.boxWidth * scale,
          height: drawn.layout.boxHeight * scale,
        }
      : null
  const percent = Math.round((progress ?? 0) * 100)
  const removing = !hasText && initial !== null

  return (
    <>
      <header className="mx-auto flex w-full max-w-xl items-center justify-between px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] lg:max-w-none lg:px-6 lg:pt-5">
        <h2 className="text-base font-semibold text-slate-50 lg:text-lg">텍스트 넣기</h2>
        <p className="text-sm text-slate-400">{hasText ? '끌어서 위치를 옮기세요' : '글자를 입력하세요'}</p>
      </header>

      <div className="flex min-h-0 flex-1 px-4 py-3 lg:h-[48vh] lg:w-[46rem] lg:max-w-full lg:flex-none lg:px-6">
        <div ref={areaRef} className="flex min-h-0 min-w-0 flex-1 items-center justify-center">
          {url && scale > 0 && (
            <div
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerEnd}
              onPointerCancel={onPointerEnd}
              onKeyDown={onKeyDown}
              role="group"
              tabIndex={busy || !hasText ? -1 : 0}
              aria-label="텍스트 위치, 끌거나 방향키로 이동"
              className={`relative shrink-0 touch-none select-none rounded-lg ${hasText && !busy ? 'cursor-move' : ''} ${
                busy ? 'opacity-60' : ''
              } ${focusRing}`}
              style={{ width: source.width * scale, height: source.height * scale }}
            >
              <img
                src={url}
                alt="텍스트를 넣을 GIF"
                draggable={false}
                className="pointer-events-none h-full w-full rounded-lg"
              />
              <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />
              {box && (
                <div
                  aria-hidden
                  className="pointer-events-none absolute rounded border border-dashed border-neon-mint/70"
                  style={{ left: box.left - 4, top: box.top - 4, width: box.width + 8, height: box.height + 8 }}
                />
              )}
            </div>
          )}
        </div>
      </div>

      <footer className="mx-auto w-full max-w-xl px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-1 lg:px-6 lg:pb-6">
        <textarea
          value={overlay.text}
          onChange={(e) => update({ text: e.target.value })}
          maxLength={MAX_TEXT_LENGTH}
          rows={2}
          disabled={busy}
          placeholder="넣을 글자 (줄바꿈 가능)"
          aria-label="넣을 글자"
          autoFocus={initial === null}
          // iOS Safari 의 입력 시 화면 확대를 막으려면 16px(text-base) 이상이어야 한다
          className="mb-3 block w-full resize-none rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-base text-slate-50 outline-none placeholder:text-slate-500 focus:ring-2 focus:ring-neon-aqua disabled:opacity-50"
        />

        <div className="mb-3 flex items-center gap-3">
          <div role="radiogroup" aria-label="글자 색" className="flex gap-1.5">
            {TEXT_COLORS.map((c) => {
              const selected = c.id === overlay.color
              return (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={c.label}
                  disabled={busy}
                  onClick={() => update({ color: c.id })}
                  className={`h-8 w-8 rounded-full border-2 transition disabled:opacity-50 ${focusRing} ${
                    selected ? 'scale-110 border-neon-mint shadow-glow' : 'border-white/20'
                  }`}
                  style={{ backgroundColor: c.fill }}
                />
              )
            })}
          </div>
          <button
            type="button"
            aria-pressed={overlay.outline}
            disabled={busy}
            onClick={() => update({ outline: !overlay.outline })}
            className={`ml-auto flex h-9 shrink-0 items-center gap-1 rounded-full px-3 text-sm font-medium transition-colors disabled:opacity-50 ${focusRing} ${
              overlay.outline
                ? 'bg-neon-mint/[0.14] text-neon-mint shadow-glow'
                : 'bg-white/[0.06] text-slate-300 hover:bg-white/10'
            }`}
          >
            <Type className="h-4 w-4" aria-hidden />
            테두리
          </button>
        </div>

        <label className="mb-3 flex items-center gap-3 text-sm text-slate-400">
          <span className="shrink-0">크기</span>
          <input
            type="range"
            min={TEXT_SIZE_MIN}
            max={TEXT_SIZE_MAX}
            step={0.005}
            value={overlay.size}
            disabled={busy}
            onChange={(e) => update({ size: Number(e.target.value) })}
            className="h-8 flex-1 accent-[#6cf2a8] disabled:opacity-50"
          />
        </label>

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
            onClick={() => onApply(hasText ? { ...overlay, ...(drawn?.center ?? {}) } : null)}
            disabled={busy || (!hasText && initial === null)}
            className={`relative flex h-14 flex-[1.4] items-center justify-center gap-2 overflow-hidden rounded-2xl text-base disabled:opacity-100 ${primaryButton} ${
              !busy && !hasText && initial === null ? '!opacity-40' : ''
            }`}
          >
            {busy ? (
              <>
                {/* 버튼 자체를 진행 막대로 쓴다 */}
                <span
                  aria-hidden
                  className="absolute inset-y-0 left-0 bg-ink-950/20 transition-[width] duration-150"
                  style={{ width: `${percent}%` }}
                />
                <span className="relative tabular-nums">넣는 중… {percent}%</span>
              </>
            ) : removing ? (
              <>
                <Trash2 className="h-5 w-5" aria-hidden />
                텍스트 빼기
              </>
            ) : (
              <>
                <Check className="h-5 w-5" aria-hidden />
                텍스트 넣기
              </>
            )}
          </button>
        </div>
      </footer>
    </>
  )
}
