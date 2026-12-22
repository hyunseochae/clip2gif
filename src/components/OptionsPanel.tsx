import {
  FPS_OPTIONS,
  SPEED_OPTIONS,
  WIDTH_OPTIONS,
  type GifOptions,
  type PlaybackMode,
} from '../types/gif'
import { focusRing, panel } from './ui'

interface Props {
  options: GifOptions
  disabled?: boolean
  onChange: (options: GifOptions) => void
}

const WIDTH_HINT: Record<number, string> = { 320: '저용량', 480: '표준', 640: '고화질' }
const MODES: { value: PlaybackMode; label: string }[] = [
  { value: 'normal', label: '정방향' },
  { value: 'reverse', label: '역방향' },
  { value: 'boomerang', label: '부메랑' },
]

export default function OptionsPanel({ options, disabled, onChange }: Props) {
  const set = <K extends keyof GifOptions>(key: K, value: GifOptions[K]) =>
    onChange({ ...options, [key]: value })

  return (
    <section
      aria-label="GIF 옵션"
      className={`${panel} space-y-4 p-4 ${disabled ? 'opacity-60' : ''}`}
    >
      <Segmented
        label="프레임 속도"
        value={options.fps}
        disabled={disabled}
        items={FPS_OPTIONS.map((v) => ({ value: v, label: `${v} FPS` }))}
        onSelect={(v) => set('fps', v)}
      />
      <Segmented
        label="해상도 (가로)"
        value={options.width}
        disabled={disabled}
        items={WIDTH_OPTIONS.map((v) => ({ value: v, label: `${v}px`, hint: WIDTH_HINT[v] }))}
        onSelect={(v) => set('width', v)}
      />
      <Segmented
        label="재생 속도"
        value={options.speed}
        disabled={disabled}
        items={SPEED_OPTIONS.map((v) => ({ value: v, label: `${v.toFixed(1)}x` }))}
        onSelect={(v) => set('speed', v)}
      />
      <Segmented
        label="재생 방식"
        value={options.mode}
        disabled={disabled}
        items={MODES}
        onSelect={(v) => set('mode', v)}
      />
    </section>
  )
}

function Segmented<T extends string | number>(props: {
  label: string
  value: T
  disabled?: boolean
  items: readonly { value: T; label: string; hint?: string }[]
  onSelect: (value: T) => void
}) {
  const { label, value, disabled, items, onSelect } = props
  return (
    <div role="radiogroup" aria-label={label}>
      <div className="mb-1.5 text-xs font-medium text-slate-400">{label}</div>
      <div className="flex gap-1 rounded-2xl bg-ink-950/50 p-1 ring-1 ring-inset ring-white/10">
        {items.map((item) => {
          const selected = item.value === value
          return (
            <button
              key={String(item.value)}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={disabled}
              onClick={() => onSelect(item.value)}
              className={`flex min-h-[2.75rem] flex-1 flex-col items-center justify-center rounded-xl px-1 text-sm leading-tight transition-colors ${focusRing} ${
                selected
                  ? 'bg-neon-mint/[0.14] font-semibold text-neon-mint shadow-glow'
                  : 'font-medium text-slate-300 hover:bg-white/5 hover:text-slate-100 active:bg-white/10'
              }`}
            >
              {item.label}
              {item.hint && (
                <span className={`text-[10px] font-normal ${selected ? 'text-neon-mint/80' : 'text-slate-400'}`}>
                  {item.hint}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
