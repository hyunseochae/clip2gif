import { useEffect, useMemo, useState } from 'react'
import { CircleCheck, Download, Share2, X } from 'lucide-react'
import type { GifResult } from '../types/gif'
import { canShareFile, gifFileName, shareOrDownload, toGifFile } from '../utils/shareOrDownload'
import { formatBytes } from '../utils/timeFormat'
import { ghostButton, primaryButton } from './ui'

interface Props {
  result: GifResult
  onClose: () => void
}

export default function ResultModal({ result, onClose }: Props) {
  const file = useMemo(() => toGifFile(result.blob, gifFileName()), [result])
  const shareable = useMemo(() => canShareFile(file), [file])
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file)
    setUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [file])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const action = 'flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl text-base'

  return (
    // 모바일: 전체 화면 시트 (버튼은 하단) / 데스크톱: 가운데 뜨는 대화상자
    <div
      role="dialog"
      aria-modal="true"
      aria-label="변환 결과"
      onClick={(e) => {
        // 대화상자 바깥(어두운 배경)을 누르면 닫는다
        if (e.target === e.currentTarget) onClose()
      }}
      className="fixed inset-0 z-50 flex flex-col bg-ink-950/90 backdrop-blur-xl lg:items-center lg:justify-center lg:p-8"
    >
      <div className="flex min-h-0 w-full flex-1 flex-col lg:max-h-full lg:w-auto lg:min-w-[30rem] lg:max-w-3xl lg:flex-none lg:rounded-3xl lg:border lg:border-white/10 lg:bg-ink-850 lg:shadow-[0_30px_80px_-20px_rgba(0,0,0,0.85)]">
        <header className="mx-auto flex w-full max-w-xl items-center justify-between px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] lg:max-w-none lg:px-6 lg:pt-5">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-50 lg:text-lg">
            <CircleCheck className="h-5 w-5 text-neon-mint" aria-hidden />
            GIF 완성!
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

        <div className="flex min-h-0 flex-1 items-center justify-center px-4 py-2 lg:px-6 lg:py-3">
          {url && (
            <img
              src={url}
              alt="변환된 GIF 미리보기"
              className="max-h-full max-w-full rounded-2xl object-contain shadow-[0_0_0_1px_rgba(255,255,255,0.12),0_0_48px_-12px_rgba(108,242,168,0.5)] lg:max-h-[58vh]"
            />
          )}
        </div>

        <footer className="mx-auto w-full max-w-xl px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 lg:px-6 lg:pb-6">
          <p className="mb-3 text-center text-sm tabular-nums text-slate-400">
            <span className="font-semibold text-neon-mint">{formatBytes(result.blob.size)}</span> ·{' '}
            {result.width}×{result.height} · {result.frameCount}프레임
          </p>
          <div className="flex gap-3">
            {shareable && (
              <button
                type="button"
                onClick={() => void shareOrDownload(file)}
                className={`${action} font-semibold ${ghostButton}`}
              >
                <Share2 className="h-5 w-5" />
                공유하기
              </button>
            )}
            <a href={url ?? undefined} download={file.name} className={`${action} ${primaryButton}`}>
              <Download className="h-5 w-5" />
              GIF 다운로드
            </a>
          </div>
        </footer>
      </div>
    </div>
  )
}
