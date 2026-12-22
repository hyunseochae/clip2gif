import { useRef, useState, type DragEvent } from 'react'
import { Info, ShieldCheck, Upload } from 'lucide-react'
import { focusRing } from './ui'

interface Props {
  onFile: (file: File) => void
  error?: string | null
}

const VIDEO_EXT = /\.(mp4|mov|m4v|webm|mkv|ogv)$/i

function isVideo(file: File) {
  // 일부 브라우저는 MOV 의 type 을 비워 두므로 확장자도 함께 확인
  return file.type.startsWith('video/') || VIDEO_EXT.test(file.name)
}

// 로고 속 프레임의 모서리 표시(뷰파인더)를 본뜬 장식
const CORNERS = [
  'left-4 top-4 rounded-tl-xl border-l-2 border-t-2',
  'right-4 top-4 rounded-tr-xl border-r-2 border-t-2',
  'bottom-4 left-4 rounded-bl-xl border-b-2 border-l-2',
  'bottom-4 right-4 rounded-br-xl border-b-2 border-r-2',
]

export default function UploadZone({ onFile, error }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [typeError, setTypeError] = useState(false)

  const pick = (file: File | undefined) => {
    if (!file) return
    if (!isVideo(file)) {
      setTypeError(true)
      return
    }
    setTypeError(false)
    onFile(file)
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    pick(e.dataTransfer.files[0])
  }

  const message = typeError ? '동영상 파일만 선택할 수 있어요.' : error

  return (
    <div className="flex flex-1 flex-col gap-4">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`group relative flex min-h-[15rem] flex-1 flex-col lg:min-h-[26rem] items-center justify-center gap-3 rounded-3xl border px-6 text-center transition-colors ${focusRing} ${
          dragging
            ? 'border-neon-mint/70 bg-neon-mint/10 shadow-glow'
            : 'border-white/10 bg-white/[0.04] shadow-glass hover:bg-white/[0.06] active:bg-white/[0.08]'
        }`}
      >
        {CORNERS.map((corner) => (
          <span
            key={corner}
            aria-hidden
            className={`pointer-events-none absolute h-6 w-6 transition-colors ${corner} ${
              dragging ? 'border-neon-mint' : 'border-neon-mint/60 group-hover:border-neon-mint'
            }`}
          />
        ))}
        <span className="mb-1 flex h-16 w-16 items-center justify-center rounded-2xl bg-neon-mint/10 text-neon-mint shadow-glow">
          <Upload className="h-7 w-7" aria-hidden />
        </span>
        <span className="text-lg font-semibold text-slate-50 lg:text-xl">동영상 선택하기</span>
        <span className="text-sm leading-relaxed text-slate-400">
          탭해서 고르거나 파일을 여기로 끌어다 놓으세요
          <br />
          MP4 · MOV · WebM
        </span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          pick(e.target.files?.[0])
          e.target.value = '' // 같은 파일을 다시 선택할 수 있도록
        }}
      />

      {message && (
        <p
          role="alert"
          className="rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          {message}
        </p>
      )}

      <ul className="space-y-2 px-1 text-xs leading-relaxed text-slate-400 lg:text-sm">
        <li className="flex gap-2">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-neon-mint" aria-hidden />
          <span>영상은 서버로 전송되지 않고 이 기기 안에서만 변환돼요.</span>
        </li>
        <li className="flex gap-2">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-neon-aqua" aria-hidden />
          <span>
            아이폰 라이브 포토는 사진 앱에서 <b className="text-slate-200">···</b> →{' '}
            <b className="text-slate-200">비디오로 저장</b> 후 선택해 주세요.
          </span>
        </li>
      </ul>
    </div>
  )
}
