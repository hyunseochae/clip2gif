import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CircleCheck, Crop, Download, Share2, Undo2, X } from 'lucide-react'
import type { GifResult } from '../types/gif'
import { isFullCrop, type CropRect } from '../utils/crop'
import { cropGif } from '../utils/gifCropClient'
import { canShareFile, gifFileName, shareOrDownload, toGifFile } from '../utils/shareOrDownload'
import { formatBytes } from '../utils/timeFormat'
import GifCropper from './GifCropper'
import { ghostButton, primaryButton } from './ui'

interface Props {
  result: GifResult
  onClose: () => void
}

export default function ResultModal({ result, onClose }: Props) {
  /** 지금 보여주고 저장·공유하는 GIF. 자르기 전에는 변환 결과 그대로. */
  const [current, setCurrent] = useState(result)
  /** 원본 기준으로 적용된 자르기 영역 (자르지 않았으면 null) */
  const [cropRect, setCropRect] = useState<CropRect | null>(null)
  const [cropOpen, setCropOpen] = useState(false)
  const [cropProgress, setCropProgress] = useState<number | null>(null)
  const [cropError, setCropError] = useState<string | null>(null)
  const cropAbortRef = useRef<AbortController | null>(null)

  const file = useMemo(() => toGifFile(current.blob, gifFileName()), [current])
  const shareable = useMemo(() => canShareFile(file), [file])
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file)
    setUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [file])

  // 닫힐 때 진행 중인 자르기 작업(워커)을 중단
  useEffect(() => () => cropAbortRef.current?.abort(), [])

  const closeCrop = useCallback(() => {
    cropAbortRef.current?.abort()
    cropAbortRef.current = null
    setCropProgress(null)
    setCropError(null)
    setCropOpen(false)
  }, [])

  const resetCrop = () => {
    setCurrent(result)
    setCropRect(null)
  }

  // 자르기는 항상 원본 GIF 에서 다시 잘라낸다 → 영역을 몇 번이고 고쳐 잡을 수 있다
  const applyCrop = async (rect: CropRect) => {
    if (isFullCrop(rect, result)) {
      resetCrop()
      closeCrop()
      return
    }
    const ac = new AbortController()
    cropAbortRef.current = ac
    setCropError(null)
    setCropProgress(0)
    try {
      const cropped = await cropGif(result, rect, setCropProgress, ac.signal)
      if (ac.signal.aborted) return
      setCurrent(cropped)
      setCropRect(rect)
      setCropProgress(null)
      setCropOpen(false)
    } catch {
      if (ac.signal.aborted) return
      setCropProgress(null)
      setCropError('GIF를 자르지 못했어요. 다시 시도해 주세요.')
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (cropOpen) closeCrop()
      else onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [cropOpen, closeCrop, onClose])

  const action = 'flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl text-base'
  const chip = `flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-medium ${ghostButton}`

  return (
    // 모바일: 전체 화면 시트 (버튼은 하단) / 데스크톱: 가운데 뜨는 대화상자
    <div
      role="dialog"
      aria-modal="true"
      aria-label={cropOpen ? 'GIF 자르기' : '변환 결과'}
      onClick={(e) => {
        // 대화상자 바깥(어두운 배경)을 누르면 닫는다. 자르는 중에는 실수로 닫히지 않게 한다.
        if (e.target === e.currentTarget && !cropOpen) onClose()
      }}
      className="fixed inset-0 z-50 flex flex-col bg-ink-950/90 backdrop-blur-xl lg:items-center lg:justify-center lg:p-8"
    >
      <div className="flex min-h-0 w-full flex-1 flex-col lg:max-h-full lg:w-auto lg:min-w-[30rem] lg:max-w-3xl lg:flex-none lg:rounded-3xl lg:border lg:border-white/10 lg:bg-ink-850 lg:shadow-[0_30px_80px_-20px_rgba(0,0,0,0.85)]">
        {cropOpen ? (
          <GifCropper
            source={result}
            initialRect={cropRect}
            progress={cropProgress}
            error={cropError}
            onApply={(rect) => void applyCrop(rect)}
            onCancel={closeCrop}
          />
        ) : (
          <>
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
                <span className="font-semibold text-neon-mint">{formatBytes(current.blob.size)}</span> ·{' '}
                {current.width}×{current.height} · {current.frameCount}프레임
              </p>
              <div className="mb-3 flex justify-center gap-2">
                <button type="button" onClick={() => setCropOpen(true)} className={chip}>
                  <Crop className="h-4 w-4 text-neon-mint" aria-hidden />
                  {cropRect ? '다시 자르기' : '자르기'}
                </button>
                {cropRect && (
                  <button type="button" onClick={resetCrop} className={chip}>
                    <Undo2 className="h-4 w-4 text-neon-mint" aria-hidden />
                    원본으로
                  </button>
                )}
              </div>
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
          </>
        )}
      </div>
    </div>
  )
}
